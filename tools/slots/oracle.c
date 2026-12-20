// Sky Oracle (tumble / pay-anywhere / multiplier orbs mechanic) Monte Carlo.
// 6 columns x 5 rows. Cell codes: 0..8 symbols, 9 scatter, 10..24 multiplier orbs.
// usage: oracle N seed < weights   (weights: 25 base, 25 free-spin)
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <math.h>
#define C 6
#define R 5
// pays in 1/100 of total bet, tiers 8-9, 10-11, 12+
int PAY[9][3]={{25,75,200},{40,90,400},{50,100,500},{80,120,800},{100,150,1000},{150,200,1200},{200,500,1500},{250,1000,2500},{1000,2500,5000}};
int SCAT[7]={0,0,0,0,300,500,10000};
int MULT[15]={2,3,4,5,6,8,10,12,15,20,25,50,100,250,500};
int W[2][25], CUM[2][25], TOT[2];
uint64_t s; static inline uint64_t xr(){s^=s<<13;s^=s>>7;s^=s<<17;return s;}
static inline int draw(int t){int x=xr()%TOT[t]; for(int k=0;k<25;k++) if(x<CUM[t][k]) return k; return 0;}
#define MAXTUMBLE 30
// plays one spin (with tumbles); returns pay units (before multiplier), sets *msum (sum of orbs on final screen), *sc (scatters on initial screen)
long spin(int t, long *msum, int *sc){
  int g[C][R];
  for(int c=0;c<C;c++) for(int r=0;r<R;r++) g[c][r]=draw(t);
  int s0=0; for(int c=0;c<C;c++) for(int r=0;r<R;r++) if(g[c][r]==9) s0++;
  *sc=s0;
  long pay=0;
  for(int k=0;k<MAXTUMBLE;k++){
    int cnt[9]={0}; for(int c=0;c<C;c++) for(int r=0;r<R;r++) if(g[c][r]<9) cnt[g[c][r]]++;
    int any=0; long p=0; int rm[9]={0};
    for(int y=0;y<9;y++) if(cnt[y]>=8){ any=1; rm[y]=1; p+=PAY[y][cnt[y]>=12?2:cnt[y]>=10?1:0]; }
    if(!any) break;
    pay+=p;
    for(int c=0;c<C;c++){ int col[R],n=0; for(int r=R-1;r>=0;r--){ int v=g[c][r]; if(!(v<9 && rm[v])) col[n++]=v; }
      // col holds survivors bottom-up; refill on top
      int miss=R-n; for(int r=R-1,i=0;r>=0;r--,i++) g[c][r]= i<n ? col[i] : -1;
      for(int r=0;r<miss;r++) g[c][r]=draw(t);
    }
  }
  long m=0; for(int c=0;c<C;c++) for(int r=0;r<R;r++) if(g[c][r]>=10) m+=MULT[g[c][r]-10];
  *msum=m;
  return pay;
}
int main(int argc,char**argv){
  for(int t=0;t<2;t++){TOT[t]=0; for(int k=0;k<25;k++){ if(scanf("%d",&W[t][k])!=1) return 1; TOT[t]+=W[t][k]; CUM[t][k]=TOT[t]; }}
  long N=atol(argv[1]); s=88172645463325252ULL ^ (uint64_t)atol(argv[2])*0x9E3779B97F4A7C15ULL;
  double tot=0,sq=0,base=0,fsw=0; long trig=0,hit=0,capped=0,big=0; double mx=0;
  for(long i=0;i<N;i++){
    long ms; int sc; long p=spin(0,&ms,&sc);
    double w = p>0 && ms>0 ? (double)p*ms : p;   // units of bet/100
    w += SCAT[sc>6?6:sc];
    base+=w;
    if(sc>=4){ trig++;
      int left=15, done=0; long tm=0; double f=0;
      while(left>0){ left--; done++; long m2; int s2; long p2=spin(1,&m2,&s2);
        if(p2>0 && m2>0) tm+=m2;
        f += p2>0 ? (double)p2*(tm>0?tm:1) : 0;
        f += SCAT[s2>6?6:s2];
        if(s2>=3 && done+left+5<=50) left+=5; }
      w+=f; fsw+=f; }
    if(w>500000){ w=500000; capped++; }
    if(w>0) hit++; if(w>=10000) big++; if(w>mx) mx=w;
    tot+=w; sq+=w*w;
  }
  double mean=tot/N, sd=sqrt(sq/N-mean*mean);
  printf("RTP %.3f%% (±%.3f) base %.2f%% fs %.2f%% hit %.3f trig 1/%.0f  >=100x 1/%.0f  max %.0fx capped %ld\n", mean, 1.96*sd/sqrt(N), base/N, fsw/N, (double)hit/N, (double)N/trig, big?(double)N/big:0, mx/100, capped);
}
