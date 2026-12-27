// Simulator of the seven slots. Same rules, same order of draws as the contracts (casino/sources) and the site.
//   sim <game> <rounds> <seed> [buy]    RTP, with a 95% interval, and other statistics
//   sim <game> replay [buy] < rounds    reads "count code code ...", prints the win of each round
// build: gcc -O3 -march=native -o sim sim.c -lm
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
#include "tables.h"
typedef uint64_t u64;
#define MAXC 200000
static int cells[MAXC], nc, replay; static u64 S;
static inline u64 rnd(void){ S^=S<<13; S^=S>>7; S^=S<<17; return S*0x2545F4914F6CDD1DULL>>32; }
static inline int rec(int v){ if(replay) return cells[nc++]; cells[nc++]=v; return v; }
#define TAB(t) rec((t)[rnd()&1023])
#define STOP() rec(rnd()&63)
static int gfree; static long fsw;
#define CAPSPINS FREE_CAP

static inline void reels(const int*strip,int g[5][3]){ for(int r=0;r<5;r++){ int p=STOP(); for(int k=0;k<3;k++) g[r][k]=strip[r*64+((p+k)&63)]; } }

// ---------- Pearl Diver ----------
static long pearl_lines(int g[5][3]){ long u=0; for(int l=0;l<10;l++){ int s; int n=0; int a=-1;
    for(int r=0;r<5;r++){ int v=g[r][pearl_LINES[l*5+r]]; if(v==11){n++;continue;} if(a<0)a=v; else if(v!=a)break; n++; }
    s=a<0?8:a; u+=pearl_PAY[s*6+n]; } return u; }
static long pearl_bonus(int spins){
  long u=0; int total=0,batch=0,left=spins;
  while(left>0){ left--; gfree++; int g[5][3]; reels(pearl_FREE,g); u+=pearl_lines(g);
    int d=0; long v=0; for(int r=0;r<5;r++)for(int k=0;k<3;k++){ if(g[r][k]==11)d++; if(g[r][k]==9) v+=pearl_VAL[TAB(pearl_VAL_T)]; }
    u+=d*v*pearl_LEVEL[batch]; total+=d;
    if(left==0&&batch<3&&total>=4*(batch+1)){ batch++; left=10; } }
  return u; }
static long pearl(int buy){ if(buy) return pearl_bonus(pearl_BUY_SPINS);
  int g[5][3]; reels(pearl_BASE,g); long u=pearl_lines(g); int sc=0; for(int r=0;r<5;r++)for(int k=0;k<3;k++)sc+=g[r][k]==10;
  if(sc>5)sc=5; if(sc>=3){ long f=pearl_bonus(pearl_SPINS[sc]); fsw=f; u+=f; } return u; }

// ---------- Honey Garden ----------  bitboard: column c, row r -> bit c*8+r
#define HB(c,r) (1ULL<<((c)*8+(r)))
static const u64 HM=0x7F7F7F7F7F7F7FULL;
static long honey_spin(const int*t,int spot[49],int*sc){
  int g[49]; for(int i=0;i<49;i++) g[i]=TAB(t);
  long pay=0;
  for(int it=0;it<30;it++){
    u64 m[8]={0}; for(int i=0;i<49;i++) m[g[i]]|=1ULL<<(i/7*8+i%7);
    u64 rm=0;
    for(int s=0;s<7;s++){ u64 b=m[s]; if(__builtin_popcountll(b)<5)continue;
      while(b){ u64 q=b&-b,p; do{ p=q; q|=(q<<1|q>>1|q<<8|q>>8)&b; }while(q!=p); b&=~q; int n=__builtin_popcountll(q); if(n<5)continue;
        int mul=0; u64 z=q; while(z){ int k=__builtin_ctzll(z); z&=z-1; int i=k/8*7+k%8; if(spot[i]>1) mul+=1<<(spot[i]-1); }
        pay+=(long)honey_PAY[s*11+(n>15?15:n)-5]*(mul?mul:1); rm|=q; } }
    if(!rm)break;
    for(int c=0;c<7;c++){ int w=6; for(int r=6;r>=0;r--){ int i=c*7+r; if(rm>>(c*8+r)&1){ if(spot[i]<honey_MAX_SPOT)spot[i]++; } else g[c*7+w--]=g[i]; }
      for(int r=0;r<=w;r++) g[c*7+r]=TAB(t); } }
  int k=0; for(int i=0;i<49;i++)k+=g[i]==7; *sc=k>7?7:k; return pay; }
static long honey_bonus(int spins){ int spot[49]={0}; long u=0; int left=spins>CAPSPINS?CAPSPINS:spins,done=0; while(left>0){ left--; done++; gfree++; int sc; u+=honey_spin(honey_FREE,spot,&sc);
    if(sc>=3){ left+=honey_SPINS[sc]; if(done+left>CAPSPINS) left=CAPSPINS-done; } } return u; }
static long honey(int buy){ if(buy) return honey_bonus(honey_BUY_SPINS); int spot[49]={0},sc; long u=honey_spin(honey_BASE,spot,&sc); if(sc>=3){ fsw=honey_bonus(honey_SPINS[sc]); u+=fsw; } return u; }

// ---------- Fjord ----------
static long fjord_spin(int*mult,int fs,int*sc){
  int h[6],g[6][7]; for(int c=0;c<6;c++) h[c]=TAB(fjord_HEIGHTS);
  for(int c=0;c<6;c++) for(int r=0;r<h[c];r++) g[c][r]=TAB(c==0||c==5?fjord_EDGE:fjord_MID);
  long pay=0;
  for(int it=0;it<30;it++){
    int cnt[6][12]={{0}}; for(int c=0;c<6;c++)for(int r=0;r<h[c];r++)cnt[c][g[c][r]]++;
    int win=0,reach[10]={0}; long p=0;
    for(int s=0;s<10;s++){ if(!cnt[0][s])continue; long ways=cnt[0][s]; int n=1; while(n<6){ int k=cnt[n][s]+cnt[n][10]; if(!k)break; ways*=k; n++; }
      int x=fjord_PAY[s*7+n]; if(x){ p+=ways*x; win=1; reach[s]=n; } }
    if(!win)break;
    pay+=p**mult; if(fs)(*mult)++;
    int wr=0; for(int s=0;s<10;s++) if(reach[s]>wr)wr=reach[s];
    for(int c=0;c<6;c++){ int w=h[c]-1; for(int r=h[c]-1;r>=0;r--){ int v=g[c][r]; int rm= v==10? c<wr : v<10&&c<reach[v]; if(!rm) g[c][w--]=v; }
      for(int r=0;r<=w;r++) g[c][r]=TAB(c==0||c==5?fjord_EDGE:fjord_MID); } }
  int k=0; for(int c=0;c<6;c++)for(int r=0;r<h[c];r++)k+=g[c][r]==11; *sc=k; return pay; }
static long fjord_bonus(int spins){ long u=0; int left=spins>CAPSPINS?CAPSPINS:spins,done=0,m=1; while(left>0){ left--;done++;gfree++; int sc; u+=fjord_spin(&m,1,&sc);
    if(sc>=3){ left+=fjord_RETRIGGER; if(done+left>CAPSPINS) left=CAPSPINS-done; } } return u; }
static long fjord(int buy){ if(buy) return fjord_bonus(fjord_BUY_SPINS); int m=1,sc; long u=fjord_spin(&m,0,&sc); if(sc>=4){ fsw=fjord_bonus(fjord_FREE_SPINS+(sc-4)*fjord_EXTRA); u+=fsw; } return u; }

// ---------- Caravan ----------
static long caravan_hold(int coins,long v){ // v = value of the coins on the board
  int left=3; while(left>0&&coins<15){ left--; gfree++; int e=15-coins,got=0; for(int i=0;i<e;i++){ int x=rec((int)(rnd()&1023)<caravan_HIT); if(x){ v+=caravan_VAL[TAB(caravan_VAL_T)]; got++; } }
    coins+=got; if(got)left=3; }
  if(coins==15)v+=caravan_GRAND; return v; }
static long caravan(int buy){
  if(buy){ long v=0; for(int i=0;i<caravan_BUY_COINS;i++) v+=caravan_VAL[TAB(caravan_VAL_T)]; return caravan_hold(caravan_BUY_COINS,v); }
  int g[5][3]; reels(caravan_REELS,g); long u=0;
  for(int l=0;l<20;l++){ int n=0,a=-1; for(int r=0;r<5;r++){ int s=g[r][caravan_LINES[l*5+r]]; if(s==9){n++;continue;} if(a<0)a=s; else if(s!=a)break; n++; } u+=caravan_PAY[(a<0?9:a)*6+n]; }
  int k=0; long v=0; for(int r=0;r<5;r++)for(int j=0;j<3;j++) if(g[r][j]==10){ k++; v+=caravan_VAL[TAB(caravan_VAL_T)]; }
  if(k>=6){ fsw=caravan_hold(k,v); u+=fsw; } return u; }

// ---------- Gelato ----------
static long gelato_spin(const int*t,int*sc){
  int g[6][5],k=0; for(int c=0;c<6;c++)for(int r=0;r<5;r++){ g[c][r]=TAB(t); k+=g[c][r]==9; } *sc=k>6?6:k;
  long pay=0; for(int it=0;it<30;it++){ int cnt[24]={0}; for(int c=0;c<6;c++)for(int r=0;r<5;r++)cnt[g[c][r]]++;
    int rm=0; for(int s=0;s<9;s++) if(cnt[s]>=8){ rm|=1<<s; pay+=gelato_PAY[s*3+(cnt[s]>=12?2:cnt[s]>=10)]; }
    if(!rm)break;
    for(int c=0;c<6;c++){ int w=4; for(int r=4;r>=0;r--){ int v=g[c][r]; if(!(rm>>v&1)) g[c][w--]=v; } for(int r=0;r<=w;r++) g[c][r]=TAB(t); } }
  int m=0; for(int c=0;c<6;c++)for(int r=0;r<5;r++) if(g[c][r]>9)m+=gelato_MULT[g[c][r]-10];
  return pay*(m?m:1)+gelato_SCAT[*sc]; }
static long gelato_bonus(int spins){ long u=0; int left=spins>CAPSPINS?CAPSPINS:spins,done=0; while(left>0){ left--;done++;gfree++; int sc; u+=gelato_spin(gelato_FREE,&sc); if(sc>=3){ left+=gelato_RETRIGGER; if(done+left>CAPSPINS)left=CAPSPINS-done; } } return u; }
static long gelato(int buy){ if(buy) return gelato_bonus(gelato_BUY_SPINS); int sc; long u=gelato_spin(gelato_BASE,&sc); if(sc>=4){ fsw=gelato_bonus(gelato_FREE_SPINS); u+=fsw; } return u; }

// ---------- Rooftop Cats ----------  wild[c][r] = 0 or its multiplier
static long cats_spin(int wild[5][3],int stick,int*sc){
  int g[5][3]; reels(stick?cats_FREE:cats_BASE,g); int w[5][3]; int k=0;
  for(int c=0;c<5;c++)for(int r=0;r<3;r++){ int m=wild[c][r]; if(!m&&g[c][r]==10){ m=rec((rnd()&3)<cats_THREE?3:2); if(stick)wild[c][r]=m; } w[c][r]=m; k+=g[c][r]==11; }
  *sc=k; long u=0;
  for(int l=0;l<20;l++){ int n=0,a=-1,m=0; for(int c=0;c<5;c++){ int r=cats_LINES[l*5+c]; if(w[c][r]){ m+=w[c][r]; n++; continue; } int s=g[c][r]; if(a<0)a=s; else if(s!=a)break; n++; }
    u+=(long)cats_PAY[a*6+n]*(m?m:1); }
  return u; }
static long cats_bonus(int spins){ int w[5][3]={{0}},sc; long u=0; if(!spins) for(int i=0;i<9;i++) spins+=rec(cats_ROOF[rnd()&3]); while(spins-->0){ gfree++; u+=cats_spin(w,1,&sc); } return u; }
static long cats(int buy){ if(buy) return cats_bonus(cats_BUY_SPINS); int w[5][3]={{0}},sc; long u=cats_spin(w,0,&sc); if(sc>=3){ u+=cats_SCAT_PAY; fsw=cats_bonus(0); u+=fsw; } return u; }

// ---------- Tea House ----------
static long tea_spin(const int*mt,const int*edge,const int*mid,int*sc){
  int g[5][4]; for(int c=0;c<5;c++)for(int r=0;r<4;r++) g[c][r]=TAB(c>0&&c<4?mid:edge);
  long pay=0;
  for(int it=0;it<30;it++){ int cnt[5][10]={{0}}; for(int c=0;c<5;c++)for(int r=0;r<4;r++)cnt[c][g[c][r]&15]++;
    int reach[10]={0},wr=0; long p=0;
    for(int s=0;s<8;s++){ long ways=cnt[0][s]; if(!ways)continue; int n=1; while(n<5){ int k=cnt[n][s]+cnt[n][8]; if(!k)break; ways*=k;n++; } if(n>=3){ p+=ways*tea_PAY[s*6+n]; reach[s]=n; if(n>wr)wr=n; } }
    if(!wr)break; pay+=p*mt[it>3?3:it];
    for(int c=0;c<5;c++){ int w=3; for(int r=3;r>=0;r--){ int v=g[c][r],s=v&15; int rm= s==8? c<wr : s<8&&c<reach[s]; if(rm&&v>=16){ g[c][w--]=8; continue; } if(!rm) g[c][w--]=v; } for(int r=0;r<=w;r++) g[c][r]=TAB(c>0&&c<4?mid:edge); } }
  int k=0; for(int c=0;c<5;c++)for(int r=0;r<4;r++)k+=g[c][r]==9; *sc=k; return pay; }
static long tea_bonus(int spins){ long u=0; int left=spins>CAPSPINS?CAPSPINS:spins,done=0; while(left>0){ left--;done++;gfree++; int sc; u+=tea_spin(tea_M_FREE,tea_F_EDGE,tea_F_MID,&sc); if(sc>=3){ left+=tea_FREE_SPINS+(sc-3)*tea_EXTRA; if(done+left>CAPSPINS)left=CAPSPINS-done; } } return u; }
static long tea(int buy){ if(buy) return tea_bonus(tea_BUY_SPINS); int sc; long u=tea_spin(tea_M_BASE,tea_EDGE,tea_MID,&sc); if(sc>=3){ fsw=tea_bonus(tea_FREE_SPINS+(sc-3)*tea_EXTRA); u+=fsw; } return u; }

struct { const char*n; long(*f)(int); } G[]={{"pearl",pearl},{"honey",honey},{"fjord",fjord},{"caravan",caravan},{"gelato",gelato},{"cats",cats},{"tea",tea}};
int main(int c,char**v){
  int k=-1; for(int i=0;i<7;i++) if(c>2&&!strcmp(v[1],G[i].n))k=i; if(k<0){ fprintf(stderr,"see the top of sim.c\n"); return 1; }
  if(!strcmp(v[2],"replay")){ replay=1; int n; while(scanf("%d",&n)==1){ for(int i=0;i<n;i++) if(scanf("%d",cells+i)!=1)return 1; nc=0; gfree=0; long u=G[k].f(c>3); if(u>(MAX_X*100))u=(MAX_X*100); printf("%ld %d %d\n",u,gfree,nc==n); } return 0; }
  long N=atol(v[2]); S=88172645463325252ULL^(u64)atol(v[3])*0x9E3779B97F4A7C15ULL; for(int i=0;i<20;i++)rnd(); int buy=c>4;
  double tot=0,sq=0,c1=0,c2=0,fs=0; long hit=0,over=0,trig=0,big=0; double mx=0; int mc=0; int mf=0;
  #define B 400
  static double ev[B]; static long nb[B]; // by number of cells drawn, for the gas check
  for(long i=0;i<N;i++){ nc=0; gfree=0; fsw=0; double w=G[k].f(buy); if(gfree){trig++; fs+=fsw;} if(w>(MAX_X*100))w=(MAX_X*100),big++; tot+=w; sq+=w*w; c1+=w>100000?100000:w; c2+=w>200000?200000:w; hit+=w>0; over+=w>=(buy?10000:100); if(w>mx)mx=w; if(nc>mc)mc=nc; if(gfree>mf)mf=gfree;
    int b=nc/10; if(b>=B)b=B-1; ev[b]+=w-(buy?10000:100); nb[b]++; }
  double m=tot/N, sd=sqrt(sq/N-m*m), se=1.96*sd/sqrt(N), d=buy?100:1;
  printf("%-8s%s RTP %.3f%% +-%.3f | win<=1000x: %.2f%%, <=2000x: %.2f%% | bonus part %.2f%% 1 in %.0f avg %.1fx | hit %.3f, >=price %.3f | sd %.1fx | max %.0fx, capped %ld | cells max %d, free max %d\n",G[k].n,buy?" BUY":"",m/d,se/d,c1/N/d,c2/N/d,fs/N,trig?(double)N/trig:0,trig?fs/trig/100:0,(double)hit/N,(double)over/N,sd/100,mx/100,big,mc,mf);
  // A player who lets rounds with more than n cells fail must never gain by it: worst case over n
  double best=-1e18,acc=0; int at=0; for(int b=0;b<B;b++){ acc+=ev[b]; if(nb[b]&&acc>best){best=acc;at=b;} } printf("         best result of dropping long rounds: %.3f%% of the bet per try (at %d cells; -%.3f%% is fair play)\n",best/N/d,at*10+9,100-m/d);
}
