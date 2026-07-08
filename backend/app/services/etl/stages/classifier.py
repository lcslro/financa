"""Stage 3: Classify transactions using rules + keyword defaults."""

import re
from decimal import Decimal
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Category, ClassificationRule


class ClassificationResult:
    def __init__(
        self,
        category_id: Optional[int] = None,
        category_name: str = "Não Classificada",
        subcategory_id: Optional[int] = None,
        subcategory_name: Optional[str] = None,
        confidence: str = "automatic",
    ):
        self.category_id = category_id
        self.category_name = category_name
        self.subcategory_id = subcategory_id
        self.subcategory_name = subcategory_name
        self.confidence = confidence  # automatic, manual, rule_based


# Default keyword-based rules (in-code fallbacks)
DEFAULT_RULES: list[tuple[str, str, str]] = [
    # Food & Dining → Alimentação
    ("ifood", "CONTAINS", "Alimentação"),
    ("i food", "CONTAINS", "Alimentação"),
    ("restaurante", "CONTAINS", "Alimentação"),
    ("pizza", "CONTAINS", "Alimentação"),
    ("subway", "CONTAINS", "Alimentação"),
    ("lanchonete", "CONTAINS", "Alimentação"),
    ("padaria", "CONTAINS", "Alimentação"),
    ("supermercado", "CONTAINS", "Alimentação"),
    ("mercado", "CONTAINS", "Alimentação"),
    ("açougue", "CONTAINS", "Alimentação"),
    ("acougue", "CONTAINS", "Alimentação"),
    ("feira", "CONTAINS", "Alimentação"),
    ("dogão", "CONTAINS", "Alimentação"),
    ("hamburguer", "CONTAINS", "Alimentação"),
    ("hamburger", "CONTAINS", "Alimentação"),
    ("burger", "CONTAINS", "Alimentação"),
    ("ifd", "CONTAINS", "Alimentação"),
    ("sandra", "CONTAINS", "Alimentação"),
    # Transport → Transporte
    ("uber", "CONTAINS", "Transporte"),
    ("uber do brasil", "CONTAINS", "Transporte"),
    ("99 pop", "CONTAINS", "Transporte"),
    ("99taxa", "CONTAINS", "Transporte"),
    ("99 tecnologia", "CONTAINS", "Transporte"),
    ("99 do brasil", "CONTAINS", "Transporte"),
    ("taxi", "CONTAINS", "Transporte"),
    ("táxi", "CONTAINS", "Transporte"),
    ("combustível", "CONTAINS", "Transporte"),
    ("combustivel", "CONTAINS", "Transporte"),
    ("gasolina", "CONTAINS", "Transporte"),
    ("etanol", "CONTAINS", "Transporte"),
    ("pedágio", "CONTAINS", "Transporte"),
    ("pedagio", "CONTAINS", "Transporte"),
    ("estacionamento", "CONTAINS", "Transporte"),
    ("ipva", "CONTAINS", "Transporte"),
    ("seguro auto", "CONTAINS", "Transporte"),
    ("manutenção veículo", "CONTAINS", "Transporte"),
    ("manutencao veiculo", "CONTAINS", "Transporte"),
    ("oficina", "CONTAINS", "Transporte"),
    ("metro", "CONTAINS", "Transporte"),
    ("posto", "CONTAINS", "Transporte"),
    ("riocard", "CONTAINS", "Transporte"),
    ("mais mobi", "CONTAINS", "Transporte"),
    ("maismobi", "CONTAINS", "Transporte"),
    # Entertainment → Lazer
    ("cinema", "CONTAINS", "Lazer"),
    ("show", "CONTAINS", "Lazer"),
    ("teatro", "CONTAINS", "Lazer"),
    ("jogo", "CONTAINS", "Lazer"),
    ("viagem", "CONTAINS", "Lazer"),
    ("hotel", "CONTAINS", "Lazer"),
    ("passagem aérea", "CONTAINS", "Lazer"),
    ("passagem aerea", "CONTAINS", "Lazer"),
    ("ingresso", "CONTAINS", "Lazer"),
    ("ticketmaster", "CONTAINS", "Lazer"),
    ("ciclube", "CONTAINS", "Lazer"),
    ("cine", "CONTAINS", "Lazer"),
    ("manga rosa", "CONTAINS", "Lazer"),
    ("firma escritorio", "CONTAINS", "Lazer"),
    ("gin", "CONTAINS", "Lazer"),
    ("deposito", "CONTAINS", "Lazer"),
    ("bar", "CONTAINS", "Lazer"),
    ("pub", "CONTAINS", "Lazer"),
    # Subscriptions → Assinaturas
    ("assinatura", "CONTAINS", "Assinaturas"),
    ("mensalidade", "CONTAINS", "Assinaturas"),
    ("recorrente", "CONTAINS", "Assinaturas"),
    ("netflix", "CONTAINS", "Assinaturas"),
    ("prime video", "CONTAINS", "Assinaturas"),
    ("amazon prime", "CONTAINS", "Assinaturas"),
    ("spotify", "CONTAINS", "Assinaturas"),
    ("youtube", "CONTAINS", "Assinaturas"),
    ("hbo", "CONTAINS", "Assinaturas"),
    ("disney", "CONTAINS", "Assinaturas"),
    ("apple tv", "CONTAINS", "Assinaturas"),
    ("apple music", "CONTAINS", "Assinaturas"),
    ("wellhub", "CONTAINS", "Assinaturas"),
    ("spotif", "CONTAINS", "Assinaturas"),
    ("responde ai", "CONTAINS", "Assinaturas"),
    # Shopping → Compras
    ("amazon", "CONTAINS", "Compras"),
    ("mercado livre", "CONTAINS", "Compras"),
    ("magalu", "CONTAINS", "Compras"),
    ("magazine luiza", "CONTAINS", "Compras"),
    ("shopee", "CONTAINS", "Compras"),
    ("shein", "CONTAINS", "Compras"),
    ("roupa", "CONTAINS", "Compras"),
    ("calçado", "CONTAINS", "Compras"),
    ("calcado", "CONTAINS", "Compras"),
    ("eletrônico", "CONTAINS", "Compras"),
    ("eletronico", "CONTAINS", "Compras"),
    # Investments
    ("cdb", "CONTAINS", "Investimentos"),
    ("resgate", "CONTAINS", "Investimentos"),
    ("rendimento", "CONTAINS", "Investimentos"),
    ("aplicação", "CONTAINS", "Investimentos"),
    ("aplicacao", "CONTAINS", "Investimentos"),
    ("dividendo", "CONTAINS", "Investimentos"),
]


async def classify_transaction(
    db: AsyncSession,
    description: str,
    amount: Decimal,
    transaction_type: str,
    category_hint: str | None = None,
) -> ClassificationResult:
    # 1. Use hint if provided
    if category_hint:
        stmt = select(Category).where(Category.name.ilike(f"%{category_hint}%"))
        result = await db.execute(stmt)
        category = result.scalar_one_or_none()
        if category:
            return ClassificationResult(
                category_id=category.id,
                category_name=category.name,
                confidence="automatic",
            )

    # 2. Try DB rules
    stmt = select(ClassificationRule, Category).join(
        Category, ClassificationRule.category_id == Category.id
    )
    result = await db.execute(stmt)
    db_rules = result.all()

    for rule, cat in db_rules:
        if _matches_rule(description, rule.pattern, rule.rule_type):
            return ClassificationResult(
                category_id=cat.id,
                category_name=cat.name,
                confidence="rule_based",
            )

    # 3. Try default in-code rules
    desc_lower = description.lower()
    for pattern, rule_type, category_name in DEFAULT_RULES:
        if _matches_rule(desc_lower, pattern, rule_type):
            stmt = select(Category).where(Category.name == category_name)
            result = await db.execute(stmt)
            category = result.scalar_one_or_none()
            if category:
                return ClassificationResult(
                    category_id=category.id,
                    category_name=category.name,
                    confidence="automatic",
                )

    # 4. Fallback: qualquer transação não classificada → Outros
    stmt = select(Category).where(Category.name == "Outros")
    result = await db.execute(stmt)
    category = result.scalar_one_or_none()
    if category:
        return ClassificationResult(
            category_id=category.id,
            category_name=category.name,
            confidence="automatic",
        )

    return ClassificationResult()


def _matches_rule(text: str, pattern: str, rule_type: str) -> bool:
    text_lower = text.lower()
    pattern_lower = pattern.lower()

    if rule_type == "CONTAINS":
        return pattern_lower in text_lower
    elif rule_type == "STARTS_WITH":
        return text_lower.startswith(pattern_lower)
    elif rule_type == "ENDS_WITH":
        return text_lower.endswith(pattern_lower)
    elif rule_type == "EQUALS":
        return text_lower == pattern_lower
    elif rule_type == "REGEX":
        try:
            return bool(re.search(pattern, text, re.IGNORECASE))
        except re.error:
            return False
    return False
