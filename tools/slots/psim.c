// Fast Monte Carlo for Prism (same rules), for tuning. usage: psim N < strips
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
int PAY[7][6]={{0,0,0,5,10,25},{0,0,0,5,10,25},{0,0,0,7,15,40},{0,0,0,8,20,50},{0,0,0,10,25,60},{0,0,0,12,60,120},{0,0,0,25,100,250}};
int LN[10][5]={{1,1,1,1,1},{0,0,0,0,0},{2,2,2,2,2},{0,1,2,1,0},{2,1,0,1,2},{0,0,1,2,2},{2,2,1,0,0},{1,0,1,2,1},{1,2,1,0,1},{0,1,1,1,0}};
int S[5][128],L[5];
uint64_t s=88172645463325252ULL; static inline uint64_t xr(){s^=s<<13;s^=s>>7;s^=s<<17;return s;}
long win(int st[5], int mask, int *nw){
  int g[5][3]; int w=mask;
  for(int r=0;r<5;r++)for(int i=0;i<3;i++){g[r][i]=S[r][(st[r]+i)%L[r]]; if(g[r][i]==7) w|=1<<r;}
  for(int r=0;r<5;r++) if(w>>r&1) for(int i=0;i<3;i++) g[r][i]=7;
  *nw = w & ~mask; long t=0;
  for(int l=0;l<10;l++){
    int a=g[0][LN[l][0]], n=1; for(int r=1;r<5;r++){int x=g[r][LN[l][r]]; if(x==a||x==7)n++; else break;}
    if(n==5){t+=PAY[a][5];continue;} t+=PAY[a][n];
    int b=g[4][LN[l][4]], m=1; for(int r=3;r>=0;r--){int x=g[r][LN[l][r]]; if(x==b||x==7)m++; else break;} t+=PAY[b][m];
  }
  return t;
}
int main(int c, char**v){
  for(int r=0;r<5;r++){if(scanf("%d",&L[r])!=1)return 1;for(int i=0;i<L[r];i++)if(scanf("%d",&S[r][i])!=1)return 1;}
  long N=atol(v[1]); double tot=0,base=0; long hit=0,trig=0,big=0; long mx=0;
  for(long k=0;k<N;k++){int st[5]; for(int r=0;r<5;r++) st[r]=xr()%L[r];
    int nw; long w=win(st,0,&nw); base+=w; long t=w; int mask=nw;
    if(nw){trig++; int rs=0; while(nw && rs<3){ rs++; for(int r=0;r<5;r++) if(!(mask>>r&1)) st[r]=xr()%L[r]; t+=win(st,mask,&nw); mask|=nw; }}
    tot+=t; if(t>0)hit++; if(t>mx)mx=t; if(t>=500)big++;}
  printf("RTP %.3f%% base %.3f%% hit %.3f wild 1/%.1f max %ldx  >=50x 1/%.0f\n", tot/N*10, base/N*10, (double)hit/N, (double)N/trig, mx/10, big? (double)N/big:0);
}
