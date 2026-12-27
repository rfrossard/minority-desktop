# Baixa do Overture Maps os dados abertos da área: python3 campus-baixar.py building buildings (ou segment transportation, land_use base).
import sys, json, pyarrow.parquet as pq, pyarrow.fs as fs, pyarrow.compute as pc, concurrent.futures as cf, os, shapely.wkb as W, shapely.geometry as G
t,th=sys.argv[1],sys.argv[2]; X0,Y0,X1,Y1=-122.1785,37.4215,-122.1625,37.4355
s3=fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options=os.environ.get('HTTPS_PROXY') or None)
base=f'overturemaps-us-west-2/release/2026-12-16.0/theme={th}/type={t}'
files=[f.path for f in s3.get_file_info(fs.FileSelector(base)) if f.path.endswith('.parquet')]
def job(p):
    f=pq.ParquetFile(s3.open_input_file(p)); m=f.metadata; names=[m.row_group(0).column(i).path_in_schema for i in range(m.num_columns)]
    ix={k:names.index('bbox.'+k) for k in('xmin','xmax','ymin','ymax')}; gs=[]
    for g in range(m.num_row_groups):
        r=m.row_group(g); s={k:r.column(i).statistics for k,i in ix.items()}
        if s['xmin'].min<=X1 and s['xmax'].max>=X0 and s['ymin'].min<=Y1 and s['ymax'].max>=Y0: gs.append(g)
    out=[]
    for g in gs:
        tb=f.read_row_group(g); b=tb['bbox'].combine_chunks()
        k=pc.and_(pc.and_(pc.less(b.field('xmin'),X1),pc.greater(b.field('xmax'),X0)),pc.and_(pc.less(b.field('ymin'),Y1),pc.greater(b.field('ymax'),Y0)))
        out+=tb.filter(k).to_pylist()
    return out
rows=[]
with cf.ThreadPoolExecutor(24) as ex:
    for r in ex.map(job,files): rows+=r
fe=[]
for r in rows:
    g=W.loads(r.pop('geometry')); r.pop('bbox',None); fe.append({'type':'Feature','geometry':G.mapping(g),'properties':r})
json.dump(fe,open(f'{t}.json','w'),default=str); print(t,len(files),'arquivos',len(fe),'itens')
