"""Parser for Nubank credit card invoice exports."""
import csv
import io
from decimal import Decimal, InvalidOperation
from typing import Optional

from dateutil import parser as date_parser

from app.services.parsers.base import BaseParser, ParseResult, ParsedTransaction


class NubankParser(BaseParser):
    def get_instituition_name(self) -> str:
        return "Nubank"

    def can_parse(self, file_path: str) -> bool:
        try:
            with open(file_path, encoding="utf-8-sig") as f:
                content = f.read(2000).lower()
            return any(kw in content for kw in ["nubank", "fatura", "cartao", "cartão", "parcelas", "installments"])
        except Exception:
            return False

    def parse(self, file_path: str) -> ParseResult:
        result = ParseResult()

        with open(file_path, newline="", encoding="utf-8-sig") as f:
            content = f.read()

        lines = content.splitlines()
        if not lines:
            result.errors.append("Arquivo vazio")
            return result

        delimiter = ";" if ";" in lines[0] else ","

        reader = csv.DictReader(io.StringIO(content), delimiter=delimiter)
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
        desc = (
            row.get("title") or row.get("descrição") or
            row.get("descricao") or row.get("desc") or ""
        ).strip()
        if not desc:
            return None

        raw_amount = (
            row.get("amount") or row.get("valor") or "0"
        ).strip()
        try:
            amount = self._parse_br_amount(raw_amount)
        except (InvalidOperation, ValueError):
            return f"Valor inválido: '{raw_amount}'"

        raw_date = (
            row.get("date") or row.get("data") or ""
        ).strip()
        try:
            parsed_date = date_parser.parse(raw_date, dayfirst=True).date()
        except (ValueError, TypeError):
            return f"Data inválida: '{raw_date}'"

        installments_raw = (
            row.get("installments") or row.get("parcelas") or ""
        ).strip()
        installment_num = None
        total_install = None
        if installments_raw and "/" in installments_raw:
            parts = installments_raw.split("/")
            try:
                installment_num = int(parts[0])
                total_install = int(parts[1])
            except (ValueError, IndexError):
                pass

        fingerprint = f"{desc}|{amount}|{parsed_date}"
        if fingerprint in seen:
            return None
        seen.add(fingerprint)

        category = (row.get("category") or row.get("categoria") or "").lower()

        txn = ParsedTransaction(
            description=desc,
            amount=abs(amount),
            type="EXPENSE",
            transaction_date=parsed_date,
            original_description=desc,
            category_hint=category if category else None,
            installment_number=installment_num,
            total_installments=total_install,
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
