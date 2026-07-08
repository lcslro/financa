"""Parser for Banco Inter bank statement exports."""
import csv
import io
from decimal import Decimal, InvalidOperation
from typing import Optional

from dateutil import parser as date_parser

from app.services.parsers.base import BaseParser, ParseResult, ParsedTransaction


class InterParser(BaseParser):
    def get_instituition_name(self) -> str:
        return "Banco Inter"

    def can_parse(self, file_path: str) -> bool:
        try:
            with open(file_path, encoding="utf-8-sig") as f:
                content = f.read(2000)
            lower = content.lower()
            return ("extrato" in lower and "conta" in lower) or (
                "data lançamento" in lower or "data lancamento" in lower
            )
        except Exception:
            return False

    def parse(self, file_path: str) -> ParseResult:
        result = ParseResult()

        with open(file_path, newline="", encoding="utf-8-sig") as f:
            content = f.read()

        lines = content.splitlines()
        header_idx = -1
        for i, line in enumerate(lines):
            lower = line.lower()
            if "data" in lower and ("histórico" in lower or "historico" in lower) and "valor" in lower:
                header_idx = i
                break

        if header_idx < 0:
            result.errors.append("Formato Inter não reconhecido")
            return result

        reader = csv.DictReader(
            io.StringIO("\n".join(lines[header_idx:])), delimiter=";"
        )
        rows = [
            {k.strip().lower(): v.strip() if v else "" for k, v in row.items()}
            for row in reader
            if any(v.strip() for v in row.values())
        ]
        result.total_rows = len(rows)

        seen = set()
        for row in rows:
            err = self._parse_row(row, result, seen)
            if err:
                result.errors.append(err)
            else:
                result.processed_rows += 1

        return result

    def _parse_row(self, row: dict, result: ParseResult, seen: set) -> Optional[str]:
        historico = row.get("histórico", row.get("historico", "")).strip()
        descricao = row.get("descrição", row.get("descricao", "")).strip()
        desc = f"{historico} - {descricao}" if historico and descricao else (historico or descricao)
        if not desc:
            return None

        raw_amount = row.get("valor", "0").strip()
        try:
            amount = self._parse_br_amount(raw_amount)
        except (InvalidOperation, ValueError):
            return f"Valor inválido: '{raw_amount}'"

        raw_date = row.get("data lançamento", row.get("data lancamento", row.get("data", ""))).strip()
        try:
            parsed_date = date_parser.parse(raw_date, dayfirst=True).date()
        except (ValueError, TypeError):
            return f"Data inválida: '{raw_date}'"

        fingerprint = f"{desc}|{amount}|{parsed_date}"
        if fingerprint in seen:
            return None
        seen.add(fingerprint)

        txn = ParsedTransaction(
            description=desc,
            amount=abs(amount),
            type="EXPENSE" if amount < 0 else "INCOME",
            transaction_date=parsed_date,
            original_description=desc,
        )
        txn.fingerprint = self.generate_fingerprint(txn)
        result.transactions.append(txn)
        return None

    def _parse_br_amount(self, raw: str) -> Decimal:
        raw = raw.strip().replace("R$", "").replace("r$", "").replace(" ", "")
        if "," in raw and "." in raw:
            if raw.rfind(",") > raw.rfind("."):
                raw = raw.replace(".", "").replace(",", ".")
            else:
                raw = raw.replace(",", "")
        elif "," in raw:
            raw = raw.replace(",", ".")
        if not raw:
            raise InvalidOperation("Valor vazio")
        return Decimal(raw)
