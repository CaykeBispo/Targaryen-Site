"""Ajustes que mudam entre o seu computador e a publicação."""

import os
from pathlib import Path

# A Vercel define a variável VERCEL sozinha; lá o padrão já é produção.
_padrao = "producao" if os.getenv("VERCEL") else "desenvolvimento"
AMBIENTE = os.getenv("AMBIENTE", _padrao)
PRODUCAO = AMBIENTE == "producao"

# Pasta com as páginas do site (HTML, CSS e JavaScript prontos).
PASTA_SITE = Path(__file__).resolve().parent.parent / "site"
