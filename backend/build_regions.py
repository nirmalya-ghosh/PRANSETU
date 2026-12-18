"""Build with Python 3 and Shapely 2. Source and limitations in NATIONAL.md."""
import hashlib,json,sys,struct,gzip
from pathlib import Path
from shapely.geometry import shape,MultiPolygon,mapping
from shapely import make_valid
source=Path(sys.argv[1])
revision=hashlib.sha256(source.read_bytes()).hexdigest()
root=Path(__file__).resolve().parents[1]
assets=root/'android/PRANSETU/app/src/main/assets'
assets.mkdir(exist_ok=True)
catalog=[]
url="https://mapservice.gov.in/gismapservice/rest/services/BharatMapService/Admin_Boundary_Village/MapServer/1"
states={}
with gzip.GzipFile(str(assets/'india.dat'),'wb',mtime=0) as binary,open(sys.argv[2],'w',encoding='utf8') as sql:
 def write(fmt,*args):binary.write(struct.pack('>'+fmt,*args))
 def region(code,state,district,parent,name,level,geom='null'):
  quote=lambda v:"'"+v.replace("'","''")+"'" if v else 'null'
  vals=','.join(map(quote,[code,state,district,parent,name,level]))
  print(f"insert into public.regions values({vals},{geom},'{url}','{revision}') on conflict(code) do update set boundary=excluded.boundary,name=excluded.name,revision=excluded.revision;",file=sql)
 print('begin;',file=sql)
 for line in source.open(encoding='utf8'):
  feature=json.loads(line)
  p=feature['properties']
  if not p['dist_lgd']:continue
  st='S'+str(p['state_lgd'])
  code='D'+str(p['dist_lgd'])
  name=p['dtname']
  if st not in states:
   states[st]={'S1':'Jammu and Kashmir','S35':'Andaman and Nicobar Islands','S38':'Dadra and Nagar Haveli and Daman and Diu'}.get(st,p['stname'].title())
   region(st,st,None,None,states[st],'state')
  poly=make_valid(shape(feature['geometry']))
  def parts(g):
   if g.geom_type=='Polygon':yield g
   elif hasattr(g,'geoms'):
    for q in g.geoms:yield from parts(q)
  poly=MultiPolygon(list(parts(poly)))
  assert poly.is_valid and not poly.is_empty,code
  center=poly.representative_point()
  catalog.append(dict(state=st,stateName=states[st],code=code,name=name,lat=round(center.y,5),lon=round(center.x,5)))
  region(code,st,code,st,name,'district',"st_setsrid(st_geomfromgeojson('"+json.dumps(mapping(poly),separators=(',',':'))+"'),4326)")
  simple=poly.simplify(.00012,preserve_topology=True)
  polygons=list(parts(simple))
  write('i4di',int(code[1:]),*poly.bounds,len(polygons))
  for g in polygons:
   rings=[g.exterior,*g.interiors]
   write('i',len(rings))
   for r in rings:
    write('i',len(r.coords))
    for x,y in r.coords:write('ii',round(x*1e6),round(y*1e6))
 print('commit;',file=sql)
assert len(states)==36 and len(catalog)==len(set(c['code'] for c in catalog))
for directory in (assets,root/'web/src'):
 (directory/'india.json').write_text(json.dumps(catalog,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print(len(states),len(catalog),revision)