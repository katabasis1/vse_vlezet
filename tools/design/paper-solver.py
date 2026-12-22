#!/usr/bin/env python3
"""Design helper (S0.4): brute-force count of packings for paper levels and gift-star difficulty.
Run: python3 tools/design/paper-solver.py. The real solver is src/core/solver.ts (S3.1)."""
import itertools, sys
SH={
 'I1':['X'],'I2':['XX'],'I3':['XXX'],'I4':['XXXX'],
 'L3':['X.','XX'],'O4':['XX','XX'],'T4':['XXX','.X.'],'L4':['X..','XXX'],'S4':['.XX','XX.'],
 'P5':['XX','XX','X.'],'U5':['X.X','XXX'],'O6':['XXX','XXX'],
}
def cells(rows): return [(x,y) for y,r in enumerate(rows) for x,c in enumerate(r) if c=='X']
def norm(cs):
    mx=min(x for x,y in cs); my=min(y for x,y in cs); return tuple(sorted((x-mx,y-my) for x,y in cs))
def rots(cs):
    out=[];cur=cs
    for _ in range(4):
        n=norm(cur)
        if n not in out: out.append(n)
        cur=[(-y,x) for x,y in cur]
    return out
def count(W,H,blocked,items,limit=100000):
    free={(x,y) for x in range(W) for y in range(H)}-set(blocked)
    area=sum(len(cells(SH[i])) for i in items)
    items=sorted(items,key=lambda i:-len(cells(SH[i])))
    orient={i:rots(cells(SH[i])) for i in set(items)}
    sols=set()
    def place(idx, occ, plac):
        if len(sols)>=limit: return
        if idx==len(items):
            sols.add(frozenset(plac)); return
        it=items[idx]
        for o in orient[it]:
            for ox in range(W):
                for oy in range(H):
                    cs=[(x+ox,y+oy) for x,y in o]
                    if all(c in free and c not in occ for c in cs):
                        place(idx+1, occ|set(cs), plac+[(it,frozenset(cs))])
    place(0,frozenset(),[])
    return len(free), area, len(sols)
L={
 'L1':(2,2,[],['I2','I2']),
 'L2':(3,2,[],['I3','I2','I1']),
 'L3':(3,3,[],['L3','L3','I3']),
 'L4':(4,3,[],['O4','L3','L3','I2']),
 'L5':(4,4,[(1,1),(2,1)],['T4','L4','I3','I2','I1']),
 'L5b':(4,4,[(1,2),(2,2)],['T4','L4','I3','I2','I1']),
 'L5c':(4,4,[(1,1),(1,2)],['T4','L4','S4','I2']),
 'L5d':(5,4,[(2,1),(2,2)],['T4','L4','S4','I3','I3']),
}
for k,(W,H,b,its) in L.items():
    print(k, W,'x',H,'blocked',b,'items',its,'-> free/area/solutions', count(W,H,b,its))

def gift_stats(W,H,blocked,items,gift):
    free={(x,y) for x in range(W) for y in range(H)}-set(blocked)
    items=sorted(items,key=lambda i:-len(cells(SH[i])))
    orient={i:rots(cells(SH[i])) for i in set(items)}
    g=rots(cells(SH[gift]))
    tot=0; ok=0; seen=set()
    def place(idx, occ, plac):
        nonlocal tot, ok
        if idx==len(items):
            key=frozenset(plac)
            if key in seen: return
            seen.add(key); tot+=1
            rest=free-occ
            for o in g:
                for ox in range(W):
                    for oy in range(H):
                        cs={(x+ox,y+oy) for x,y in o}
                        if cs<=rest: ok+=1; return
            return
        it=items[idx]
        for o in orient[it]:
            for ox in range(W):
                for oy in range(H):
                    cs=[(x+ox,y+oy) for x,y in o]
                    if all(c in free and c not in occ for c in cs):
                        place(idx+1, occ|set(cs), plac+[(it,frozenset(cs))])
    place(0,frozenset(),[])
    return tot, ok
print('--- gift stats: total packings / packings leaving room for gift')
C=[
 ('L3g',3,3,[],['L3','L3','I1'],'I2'),
 ('L4g',4,3,[],['O4','L3','L3'],'I2'),
 ('L4g2',4,3,[],['O4','L3','I3'],'I2'),
 ('L5g',4,4,[(1,1),(2,1)],['T4','L4','I3','I1'],'I2'),
 ('L5g2',4,4,[(1,1),(2,1)],['T4','L4','L3','I1'],'I2'),
 ('L5g3',4,4,[(1,1),(2,1)],['T4','L4','I2','I2'],'I2'),
 ('L5g4',4,4,[(0,0),(1,0)],['T4','L4','L3','I1'],'I2'),
]
for k,W,H,b,its,gf in C:
    t,o=gift_stats(W,H,b,its,gf)
    print(k,W,'x',H,b,its,'gift',gf,'->',t,o, f'{(o/t if t else 0):.0%}')
