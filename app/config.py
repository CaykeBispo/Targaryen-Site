"""Configuração lida do ambiente ou do arquivo .env. Nada de segredo no código."""

import os
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

RAIZ = Path(__file__).resolve().parent.parent

# Pasta com as páginas do site (HTML, CSS e JavaScript prontos).
PASTA_SITE = RAIZ / "site"

# A Vercel define a variável VERCEL sozinha; lá o padrão já é produção.
NA_VERCEL = bool(os.getenv("VERCEL"))


class Config(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=RAIZ / ".env",
        env_ignore_empty=True,
        extra="ignore",
        hide_input_in_errors=True,  # erro de configuração não pode mostrar a senha do banco
    )

    ambiente: Literal["desenvolvimento", "teste", "producao"] = (
        "producao" if NA_VERCEL else "desenvolvimento"
    )
    # Sem banco as páginas continuam abrindo; só as operações que usam dados respondem 503.
    database_url: str | None = Field(default=None, repr=False)

    @property
    def producao(self) -> bool:
        return self.ambiente == "producao"

    @field_validator("database_url")
    @classmethod
    def usar_psycopg(cls, valor: str | None) -> str | None:
        """O Supabase mostra postgresql://; o SQLAlchemy precisa saber qual biblioteca usar."""
        if valor:
            for prefixo in ("postgresql://", "postgres://"):
                if valor.startswith(prefixo):
                    return "postgresql+psycopg://" + valor.removeprefix(prefixo)
        return valor


config = Config()
