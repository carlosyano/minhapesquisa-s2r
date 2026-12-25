"""Testes da ferramenta Spec2Run (3.0-a). Rodam com: python3 -m pytest tools/spec2run_testes
Não dependem de rede, de IA nem do restante do repositório: cada teste monta o que precisa."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
