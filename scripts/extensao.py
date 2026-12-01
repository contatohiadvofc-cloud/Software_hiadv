# Empacota a pasta extensao-inss em public/extensao/hiadv-leitor-inss.zip (rodar depois de mudar a extensão).
import zipfile, pathlib
src = pathlib.Path('extensao-inss'); dst = pathlib.Path('public/extensao/hiadv-leitor-inss.zip')
with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
    for f in sorted(src.iterdir()):
        z.write(f, f'hiadv-leitor-inss/{f.name}')
print(dst, dst.stat().st_size)
