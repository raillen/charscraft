"""Gera contact-sheets da matriz phase14 (before/after) + comparativo antes/depois.

Uso: python3 make_sheet.py
Saídas por pasta (before/after):
  - contact-sheet-frente.png  (6 estilos x 4 texturas)
  - contact-sheet-tres.png
  - <style>-sheet.png         (4 texturas x 2 vistas, por estilo)
E na raiz: compare-<style>.png (antes | depois, 4 texturas x 2 vistas) se ambos existirem.
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parent
STYLES = ['long_straight', 'bob', 'short_crop', 'curly_afro', 'ponytail', 'pixie']
TEXTURES = ['straight', 'wavy', 'curly', 'coily']
TEX_LABEL = {'straight': 'liso', 'wavy': 'ondulado', 'curly': 'cacheado', 'coily': 'crespo'}
VIEWS = ['frente', 'tres']
CELL = 280
PAD = 6
LABEL_H = 22
HEADER_H = 26


def load_cell(folder: Path, style: str, texture: str, view: str) -> Image.Image:
    img = Image.open(folder / f'{style}-{texture}-{view}.png').convert('RGB')
    return img.resize((CELL, CELL), Image.LANCZOS)


def grid_sheet(folder: Path, view: str) -> None:
    cols = len(TEXTURES)
    rows = len(STYLES)
    w = PAD + cols * (CELL + PAD)
    h = HEADER_H + rows * (LABEL_H + CELL + PAD) + PAD
    sheet = Image.new('RGB', (w, h), '#14181f')
    draw = ImageDraw.Draw(sheet)
    for j, tex in enumerate(TEXTURES):
        x = PAD + j * (CELL + PAD)
        draw.text((x + 4, 6), TEX_LABEL[tex], fill='#e8e2d8')
    for i, style in enumerate(STYLES):
        y = HEADER_H + i * (LABEL_H + CELL + PAD)
        draw.text((PAD + 2, y + 4), style, fill='#9fb4cc')
        for j, tex in enumerate(TEXTURES):
            x = PAD + j * (CELL + PAD)
            sheet.paste(load_cell(folder, style, tex, view), (x, y + LABEL_H))
    sheet.save(folder / f'contact-sheet-{view}.png')


def style_sheet(folder: Path, style: str) -> None:
    cols = len(TEXTURES)
    rows = len(VIEWS)
    w = PAD + cols * (CELL + PAD)
    h = HEADER_H + rows * (LABEL_H + CELL + PAD) + PAD
    sheet = Image.new('RGB', (w, h), '#14181f')
    draw = ImageDraw.Draw(sheet)
    draw.text((PAD + 2, 6), style, fill='#e8e2d8')
    for j, tex in enumerate(TEXTURES):
        x = PAD + j * (CELL + PAD)
        draw.text((x + 4, HEADER_H + 4), TEX_LABEL[tex], fill='#9fb4cc')
    for i, view in enumerate(VIEWS):
        y = HEADER_H + LABEL_H + i * (LABEL_H + CELL + PAD)
        for j, tex in enumerate(TEXTURES):
            x = PAD + j * (CELL + PAD)
            sheet.paste(load_cell(folder, style, tex, view), (x, y))
        draw.text((PAD + 2, y - 16), view, fill='#6c7f96')
    sheet.save(folder / f'{style}-sheet.png')


def compare_sheet(style: str) -> None:
    before = root / 'before'
    after = root / 'after'
    if not (before / f'{style}-straight-frente.png').exists():
        return
    if not (after / f'{style}-straight-frente.png').exists():
        return
    cols = len(TEXTURES)
    rows = len(VIEWS) * 2
    w = PAD + cols * (CELL + PAD)
    h = HEADER_H + rows * (LABEL_H + CELL + PAD) + PAD
    sheet = Image.new('RGB', (w, h), '#14181f')
    draw = ImageDraw.Draw(sheet)
    draw.text((PAD + 2, 6), f'{style}  (linhas 1-2 ANTES / linhas 3-4 DEPOIS)', fill='#e8e2d8')
    for j, tex in enumerate(TEXTURES):
        x = PAD + j * (CELL + PAD)
        draw.text((x + 4, HEADER_H + 4), TEX_LABEL[tex], fill='#9fb4cc')
    for block, folder in enumerate([before, after]):
        for i, view in enumerate(VIEWS):
            row = block * 2 + i
            y = HEADER_H + LABEL_H + row * (LABEL_H + CELL + PAD)
            for j, tex in enumerate(TEXTURES):
                x = PAD + j * (CELL + PAD)
                sheet.paste(load_cell(folder, style, tex, view), (x, y))
            draw.text((PAD + 2, y - 16), f'{"ANTES" if block == 0 else "DEPOIS"} {view}', fill='#6c7f96')
    sheet.save(root / f'compare-{style}.png')


for folder_name in ['before', 'after']:
    folder = root / folder_name
    if not (folder / 'manifest.json').exists():
        continue
    for view in VIEWS:
        grid_sheet(folder, view)
    for style in STYLES:
        style_sheet(folder, style)
    print('sheets:', folder_name)

for style in STYLES:
    compare_sheet(style)
print('done')
