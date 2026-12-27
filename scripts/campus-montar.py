# Monta src/campus.json a partir de building.json, segment.json e land_use.json (Overture Maps 2026-12-16.0), baixados com campus-baixar.py.
import json,heapq,math,collections
from shapely.geometry import shape,Point,LineString
from shapely.strtree import STRtree
LAT0,LON0=37.4277,-122.1712; KX=111320*math.cos(math.radians(LAT0)); KY=110990
m=lambda c:((c[0]-LON0)*KX,(c[1]-LAT0)*KY)
B=json.load(open('building.json'));S=json.load(open('segment.json'))
import warnings; warnings.filterwarnings("ignore")
from shapely.ops import transform
sh=lambda f:transform(lambda x,y,z=None:((x-LON0)*KX,(y-LAT0)*KY),shape(f['geometry']))
polys=[(f,sh(f)) for f in B]; tree=STRtree([p for _,p in polys])
nm=lambda f:((f['properties'].get('names') or {}).get('primary') or '')
G=collections.defaultdict(list); pos={}
WALK={'footway':1,'pedestrian':1,'path':1,'living_street':1.05,'steps':1.6,'cycleway':1.05,'residential':1.15,'service':1.25,'unclassified':1.15,'tertiary':1.15}
for f in S:
    p=f['properties']; c=p.get('class')
    if c not in WALK: continue
    if any(r['access_type']=='denied' and (not r.get('when') or not (r['when'] or {}).get('mode') or 'foot' in r['when']['mode']) and not (r.get('when') or {}).get('heading') and not (r.get('when') or {}).get('using') for r in p.get('access_restrictions') or []): continue
    ln=sh(f); L=ln.length; cs=sorted(p['connectors'],key=lambda k:k['at'])
    from shapely.ops import substring
    for a,b in zip(cs,cs[1:]):
        g=substring(ln,a['at'],b['at'],normalized=True)
        if g.length<.01: continue
        inside=sum(g.intersection(polys[i][1]).length for i in tree.query(g))/g.length
        w=g.length*WALK[c]*(1+6*inside)
        i,j=a['connector_id'],b['connector_id']; q=list(g.coords); pos[i],pos[j]=q[0],q[-1]
        G[i].append((j,w,q,nm(f),c,inside)); G[j].append((i,w,q[::-1],nm(f),c,inside))
# maior parte ligada
seen={};
for n in pos:
    if n in seen: continue
    st=[n];comp=[]
    seen[n]=n
    while st:
        u=st.pop();comp.append(u)
        for e in G[u]:
            if e[0] not in seen: seen[e[0]]=n; st.append(e[0])
big=collections.Counter(seen.values()).most_common(1)[0][0]
def near(x,y): return min((n for n in pos if seen[n]==big),key=lambda n:math.hypot(pos[n][0]-x,pos[n][1]-y))
def path(a,b):
    D={a:0};pr={};h=[(0,a)]
    while h:
        d,u=heapq.heappop(h)
        if u==b: break
        if d>D[u]: continue
        for e in G[u]:
            if d+e[1]<D.get(e[0],9e9): D[e[0]]=d+e[1];pr[e[0]]=(u,e);heapq.heappush(h,(D[e[0]],e[0]))
    r=[];u=b
    while u!=a: r.append(pr[u][1]);u=pr[u][0]
    return r[::-1]
poly={nm(f):p for f,p in polys if nm(f)}
stops=[('Oval',m((-122.16942,37.42960))),('Gates',m((-122.17321,37.42992))),('SRC',m((-122.17365,37.42955))),('Loja',m((-122.168686,37.42484)))]
from shapely.geometry import Point,LineString,MultiPolygon
from shapely.geometry.polygon import orient
CX,CY,R=0,-35,430
P=lambda p:[round((p[0]-CX)*10),round((p[1]-CY)*10)]   # decímetros, leste e norte
circle=Point(CX,CY).buffer(R)
out={'r':R,'b':[],'w':[]}
KEY={'Gates Computer Science':1,'Packard':2,'Stanford Bookstore':3}
for f,p in polys:
    if not circle.contains(p.centroid): continue
    h=f['properties'].get('height') or (f['properties'].get('num_floors') or 2)*4
    q=p.simplify(1.2); 
    for g in (q.geoms if q.geom_type=='MultiPolygon' else [q]):
        g=orient(g)
        out['b'].append([round(h,1),KEY.get(nm(f),0),[P(c) for c in g.exterior.coords[:-1]],[[P(c) for c in i.coords[:-1]] for i in g.interiors if i.length>40]])
for f in S:
    c=f['properties'].get('class')
    if c in WALK:
        q=sh(f).intersection(circle).simplify(1.5)
        for g in (q.geoms if hasattr(q,'geoms') else [q]):
            if g.geom_type=='LineString' and g.length>6: out['w'].append([P(c) for c in g.coords])
L=json.load(open('land_use.json'))
out['oval']=[P(c) for f in L if nm(f)=='The Oval' for c in sh(f).simplify(1).exterior.coords]
ns=[near(*s[1]) for s in stops[:3]]
end=near(182,-277); ns.append(end)
print('loja',[round(v) for v in pos[end]])
out['legs']=[]
for a,b in zip(ns,ns[1:]):
    r=path(a,b); pts=[]; marks=[]; d=0
    for e in r:
        L_=LineString(e[2]); 
        marks.append((round(d),e[3],round(math.degrees(math.atan2(e[2][-1][0]-e[2][0][0],e[2][-1][1]-e[2][0][1]))%360),round(L_.length))); d+=L_.length
        for c in e[2]:
            if not pts or math.dist(c,pts[-1])>.3: pts.append(c)
    if b==end:
        # A loja fica na Lasuen Mall: para em frente a ela, na própria rua.
        ln=min((sh(f) for f in S if f['properties'].get('class') in WALK and sh(f).distance(Point(174,-310))<4),key=lambda q:q.distance(Point(174,-310)))
        z=ln.interpolate(ln.project(Point(174,-310))); d+=math.dist(pts[-1],(z.x,z.y)); pts.append((z.x,z.y)); fim=(z.x,z.y)
    g=LineString(pts).simplify(.6); out['legs'].append({'m':round(d),'p':[P(c) for c in g.coords]}); print(round(d),marks)
out['stops']=[P(pos[n]) for n in ns[:3]]+[P(fim)]
out['marks']=[['Main Quad',*P(poly['Main Quad'].centroid.coords[0]),22],['Hoover Tower',*P(poly['Hoover Tower'].centroid.coords[0]),87]]
json.dump(out,open('src/campus.json','w'),separators=(',',':'))
print(len(out['b']),len(out['w']),out['stops'])
for f in S:
    if nm(f)=='Jane Stanford Way': print('JSW',[ [round(v) for v in c] for c in sh(f).coords][:2], end=' ')
for a in ('Memorial Church','Memorial Auditorium','Hoover'): print(a,[k for k in poly if a in k])
