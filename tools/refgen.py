# Run: python3 tools/refgen.py src/ref.js
# Reference reflections (kinematic, single crystal) for the diffraction table of Particle Detective.
import numpy as np, json, itertools, math
Z = dict(H=1,B=5,C=6,N=7,O=8,F=9,Na=11,Mg=12,Al=13,Si=14,S=16,Cl=17,Ca=20,Ti=22,Cr=24,Mn=25,Fe=26,Co=27,Ni=28,Cu=29,Zn=30,Ga=31,Ge=32,As=33,Se=34,Br=35,Sr=38,Mo=42,Rh=45,Pd=46,Ag=47,Cd=48,In=49,Te=52,I=53,Cs=55,Ba=56,Ce=58,W=74,Ir=77,Pt=78,Au=79,Pb=82,P=15)
fcc=[(0,0,0),(0,.5,.5),(.5,0,.5),(.5,.5,0)]
def add(a,b): return [tuple((x+y)%1 for x,y in zip(p,b)) for p in a]
def at(el,pos,occ=1.0): return [(el,p,occ) for p in pos]
def cubic(a): return np.eye(3)*a
def tet(a,c): return np.diag([a,a,c])
def hexl(a,c): return np.array([[a,0,0],[-a/2,a*math.sqrt(3)/2,0],[0,0,c]])
S=[]
def ph(f,name,struct,lat,atoms,note=''): S.append(dict(f=f,name=name,struct=struct,lat=lat,atoms=atoms,note=note))
# structure types
def FCC(el,a,name,f=None,mix=None): ph(f or el,name,'fcc',('c',a),[(el if not mix else mix,p,1) for p in fcc])
def BCC(el,a,name): ph(el,name,'bcc',('c',a),at(el,[(0,0,0),(.5,.5,.5)]))
def RS(A,B,a,f,name): ph(f,name,'rock salt',('c',a),at(A,fcc)+at(B,add(fcc,(.5,0,0))))
def ZB(A,B,a,f,name,struct='zinc blende'): ph(f,name,struct,('c',a),at(A,fcc)+at(B,add(fcc,(.25,.25,.25))))
def FL(A,B,a,f,name): ph(f,name,'fluorite',('c',a),at(A,fcc)+at(B,[add(fcc,(x,y,z))[0] for x in (.25,.75) for y in (.25,.75) for z in (.25,.75)]))
def CUP(M,O,a,f,name): ph(f,name,'cuprite',('c',a),at(O,[(0,0,0),(.5,.5,.5)])+at(M,[(.25,.25,.25),(.75,.75,.25),(.75,.25,.75),(.25,.75,.75)]))
def CSCL(A,B,a,f,name): ph(f,name,'CsCl type',('c',a),at(A,[(0,0,0)])+at(B,[(.5,.5,.5)]))
def PER(A,B,X,a,f,name): ph(f,name,'cubic perovskite',('c',a),at(A,[(0,0,0)])+at(B,[(.5,.5,.5)])+at(X,[(.5,.5,0),(.5,0,.5),(0,.5,.5)]))
def SPINEL(A,B,a,u,f,name,occB=1.0,mixA=None,mixB=None,note=''):
    a8=[(.125,.125,.125),(.875,.875,.875)]; d16=[(.5,.5,.5),(.5,.25,.25),(.25,.5,.25),(.25,.25,.5)]
    o=[(u,u,u),(u,.25-u,.25-u),(.25-u,u,.25-u),(.25-u,.25-u,u),(-u,-u,-u),(-u,u-.25,u-.25),(u-.25,-u,u-.25),(u-.25,u-.25,-u)]
    ex=lambda b:[p for q in b for p in add(fcc,q)]
    ph(f,name,'spinel',('c',a),[(mixA or A,p,1) for p in ex(a8)]+[(mixB or B,p,occB) for p in ex(d16)]+at('O',ex(o)),note)
def WZ(A,B,a,c,u,f,name): ph(f,name,'wurtzite',('h',a,c),at(A,[(1/3,2/3,0),(2/3,1/3,.5)])+at(B,[(1/3,2/3,u),(2/3,1/3,.5+u)]))
def CORUNDUM(M,a,c,z,x,f,name):
    ops=lambda x,y,z:[(x,y,z),(-y,x-y,z),(-x+y,-x,z),(y,x,-z+.5),(x-y,-y,-z+.5),(-x,-x+y,-z+.5)]
    def gen(p):
        s=set()
        for q in ops(*p)+ops(*[-t for t in p]):
            for cen in [(0,0,0),(2/3,1/3,1/3),(1/3,2/3,2/3)]:
                s.add(tuple(round((qq+cc)%1,6)%1 for qq,cc in zip(q,cen)))
        return sorted(s)
    ph(f,name,'corundum',('h',a,c),at(M,gen((0,0,z)))+at('O',gen((x,0,.25))))
# --- the phases (lattice parameters at room temperature, standard literature values)
for el,a,n in [('Au',4.0782,'gold'),('Ag',4.0857,'silver'),('Pt',3.9242,'platinum'),('Pd',3.8907,'palladium'),('Rh',3.8034,'rhodium'),('Ir',3.8394,'iridium'),('Cu',3.6149,'copper'),('Ni',3.5240,'nickel'),('Al',4.0495,'aluminium')]: FCC(el,a,n)
ph('FePt','iron–platinum, random alloy (A1)','fcc',('c',3.815),[('FePt',p,1) for p in fcc])
ph('FePt','iron–platinum, ordered alloy (L1<sub>0</sub>)','tetragonal L1<sub>0</sub>',('t',3.853,3.713),at('Fe',[(0,0,0),(.5,.5,0)])+at('Pt',[(.5,0,.5),(0,.5,.5)]))
for el,a,n in [('Fe',2.8665,'α-iron'),('Cr',2.8846,'chromium'),('Mo',3.1470,'molybdenum'),('W',3.1652,'tungsten')]: BCC(el,a,n)
ph('Co','cobalt','hcp',('h',2.507,4.069),at('Co',[(1/3,2/3,.25),(2/3,1/3,.75)]))
SPINEL('Fe','Fe',8.396,.2549,'Fe3O4','magnetite')
SPINEL('Fe','Fe',8.347,.2549,'Fe2O3','maghemite (γ-Fe<sub>2</sub>O<sub>3</sub>)',occB=(64/3-8)/16,note='Ordered vacancies add weak spots at 5.90 (110), 3.73 (210) and 3.41 (211).')
SPINEL('Co','Co',8.084,.2631,'Co3O4','cobalt(II,III) oxide')
SPINEL('Fe','CoFe',8.392,.2565,'CoFe2O4','cobalt ferrite',mixB='CoFe')
CORUNDUM('Fe',5.0356,13.7489,.35530,.3059,'Fe2O3','hematite (α-Fe<sub>2</sub>O<sub>3</sub>)')
CORUNDUM('Al',4.7589,12.9910,.35216,.30624,'Al2O3','corundum (α-Al<sub>2</sub>O<sub>3</sub>)')
for A,a,n in [('Fe',4.307,'wüstite'),('Ni',4.1771,'nickel(II) oxide'),('Co',4.2615,'cobalt(II) oxide'),('Mg',4.2112,'magnesium oxide'),('Cd',4.6953,'cadmium oxide')]: RS(A,'O',a,A+'O',n)
for A,B,a,n in [('Pb','S',5.9362,'lead sulfide'),('Pb','Se',6.1243,'lead selenide'),('Pb','Te',6.4620,'lead telluride')]: RS(A,B,a,A+B,n)
FL('Ce','O',5.4113,'CeO2','ceria'); FL('Ca','F',5.4626,'CaF2','calcium fluoride')
ph('Ce2O3','cerium(III) oxide','hexagonal (La<sub>2</sub>O<sub>3</sub> type)',('h',3.891,6.059),at('Ce',[(1/3,2/3,.2454),(2/3,1/3,-.2454%1)])+at('O',[(0,0,0),(1/3,2/3,.6471),(2/3,1/3,(-.6471)%1)]))
for A,B,a,n in [('Zn','S',5.4093,'zinc sulfide'),('Zn','Se',5.6676,'zinc selenide'),('Zn','Te',6.1037,'zinc telluride'),('Cd','S',5.8180,'cadmium sulfide'),('Cd','Se',6.077,'cadmium selenide'),('Cd','Te',6.4810,'cadmium telluride'),('Ga','As',5.6533,'gallium arsenide'),('In','P',5.8687,'indium phosphide')]: ZB(A,B,a,A+B,n)
ZB('Si','Si',5.4310,'Si','silicon','diamond'); ZB('Ge','Ge',5.6579,'Ge','germanium','diamond')
for A,B,a,c,u,n in [('Zn','S',3.8227,6.2607,.375,'zinc sulfide'),('Zn','O',3.2498,5.2066,.382,'zinc oxide'),('Cd','S',4.1360,6.7130,.377,'cadmium sulfide'),('Cd','Se',4.2990,7.0100,.376,'cadmium selenide')]: WZ(A,B,a,c,u,A+B,n)
CUP('Cu','O',4.2696,'Cu2O','copper(I) oxide'); CUP('Ag','O',4.7200,'Ag2O','silver(I) oxide')
CSCL('Cs','Br',4.296,'CsBr','caesium bromide'); CSCL('Cs','Cl',4.123,'CsCl','caesium chloride')
for X,a,n in [('Br',5.874,'caesium lead bromide'),('Cl',5.605,'caesium lead chloride'),('I',6.289,'caesium lead iodide (α, cubic)')]: PER('Cs','Pb',X,a,'CsPb'+X+'3',n)
PER('Sr','Ti','O',3.905,'SrTiO3','strontium titanate')

def fz(el):
    if el=='FePt': return (Z['Fe']**.75+Z['Pt']**.75)/2
    if el=='CoFe': return (Z['Co']**.75+2*Z['Fe']**.75)/3
    return Z[el]**.75
def elems(f):
    import re
    return sorted(set(re.findall('[A-Z][a-z]?',f)))
out=[]
DMIN=1.0
for p in S:
    t=p['lat'][0]
    A={'c':lambda:cubic(p['lat'][1]),'t':lambda:tet(p['lat'][1],p['lat'][2]),'h':lambda:hexl(p['lat'][1],p['lat'][2])}[t]()
    B=np.linalg.inv(A).T  # reciprocal rows (no 2pi)
    N=[int(np.ceil(np.linalg.norm(A[i])/DMIN))+1 for i in range(3)]
    fr=np.array([q[1] for q in p['atoms']]); w=np.array([fz(q[0])*q[2] for q in p['atoms']])
    refl={}; allr=[]
    for h in range(-N[0],N[0]+1):
        for k in range(-N[1],N[1]+1):
            for l in range(-N[2],N[2]+1):
                if h==k==l==0: continue
                g=h*B[0]+k*B[1]+l*B[2]; d=1/np.linalg.norm(g)
                if d<DMIN-1e-9: continue
                s=1/(2*d)
                F=np.sum(w*np.exp(2j*np.pi*(fr@[h,k,l])))*np.exp(-2.0*s*s)
                I=abs(F)**2
                allr.append((d,(h,k,l),I))
    allr.sort(key=lambda x:-x[0]); cur=None
    for d,hkl,I in allr:
        if cur is None or cur-d>1e-4: cur=d
        refl.setdefault(round(cur,3),[]).append((hkl,I))
    Imax=max(max(I for _,I in v) for v in refl.values())
    rows=[]
    for d,v in sorted(refl.items(),reverse=True):
        fam={}
        for hkl,I in v:
            if I/Imax<0.002: continue
            if t=='c': key=tuple(sorted(map(abs,hkl),reverse=True))
            elif t=='t': key=tuple(sorted(map(abs,hkl[:2]),reverse=True))+(abs(hkl[2]),)
            else:
                h,k,l=hkl; i=-h-k; key=(tuple(sorted([abs(h),abs(k),abs(i)],reverse=True)),abs(l))
            if key not in fam or I>fam[key][1]: fam[key]=(hkl,I)
        if not fam: continue
        labs=[]
        for key,(hkl,I) in sorted(fam.items(),key=lambda x:-x[1][1]):
            if t in 'ct': best=key
            else:
                # pick a representative with h>=k>=0 (or h>=0,k>=0)
                best=None
                for hh,kk,ll in [x for x,_ in v]:
                    if hh>=0 and kk>=0 and ll>=0 and (abs(hh),abs(kk),abs(-hh-kk))and ((tuple(sorted([abs(hh),abs(kk),abs(hh+kk)],reverse=True)),abs(ll))==key):
                        if best is None or (hh,kk)>(best[0],best[1]): best=(hh,kk,ll)
                if best is None: best=hkl
            lab=(' ' if max(map(abs,best))>9 else '').join(map(str,best))
            labs.append((lab,I/Imax))
        Itot=max(I for _,I in labs)
        rows.append([round(d,3),'/'.join(l for l,_ in labs),round(Itot*100,1)])
    lat=p['lat']
    latxt=f'a = {lat[1]:.3f} Å' if t=='c' else f'a = {lat[1]:.3f} Å, c = {lat[2]:.3f} Å'
    out.append(dict(f=p['f'],els=elems(p['f']),name=p['name'],st=p['struct'],lat=latxt,r=rows,note=p['note']))
out.append(dict(f='SiO2',els=['O','Si'],name='silica',st='amorphous',lat='',r=[],note='No spots: broad diffuse rings only.'))
out.append(dict(f='C',els=['C'],name='carbon support film',st='amorphous',lat='',r=[],note='No spots: diffuse rings near 2.1 and 1.2 Å.'))
import sys
open(sys.argv[1] if len(sys.argv)>1 else 'ref.js','w').write('// generated by tools/refgen.py: reference reflections (kinematic, single crystal, d >= 1.0 A) [d, hkl, relative intensity %]\nconst REF = '+json.dumps(out,separators=(',',':'),ensure_ascii=False)+';\n')
for p in out:
    print(p['f'],p['st'],len(p['r']))
