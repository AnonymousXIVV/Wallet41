import zipfile, os, sys

stage = sys.argv[1]
out   = sys.argv[2]

with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zf:
    for dirpath, dirnames, filenames in os.walk(stage):
        # include dot-files (e.g. .htaccess, .keep, .jwt_secret)
        for filename in filenames:
            filepath = os.path.join(dirpath, filename)
            arcname  = os.path.relpath(filepath, stage)
            zf.write(filepath, arcname)
print('ok')