// Exact RTP for Prism: enumerates all stops of the paid spin and of every respin state.
#include <stdio.h>
#include <string.h>
int PAY[7][6]={{0,0,0,5,10,25},{0,0,0,5,10,25},{0,0,0,7,15,40},{0,0,0,8,20,50},{0,0,0,10,25,60},{0,0,0,12,60,120},{0,0,0,25,100,250}};
int LN[10][5]={{1,1,1,1,1},{0,0,0,0,0},{2,2,2,2,2},{0,1,2,1,0},{2,1,0,1,2},{0,0,1,2,2},{2,2,1,0,0},{1,0,1,2,1},{1,2,1,0,1},{0,1,1,1,0}};
int S[5][128],L[5];
// win (line bets) for grid g with expanded wild reels mask; returns new wild mask in *nw
long win(int st[5], int mask, int *nw){
  int g[5][3]; int w=mask;
  for(int r=0;r<5;r++)for(int i=0;i<3;i++){g[r][i]=S[r][(st[r]+i)%L[r]]; if(g[r][i]==7) w|=1<<r;}
  for(int r=0;r<5;r++) if(w>>r&1) for(int i=0;i<3;i++) g[r][i]=7;
  *nw = w & ~mask;
  long t=0;
  for(int l=0;l<10;l++){
    int a=g[0][LN[l][0]], n=1; for(int r=1;r<5;r++){int s=g[r][LN[l][r]]; if(s==a||s==7)n++; else break;}
    if(n==5){t+=PAY[a][5];continue;}
    t+=PAY[a][n];
    int b=g[4][LN[l][4]], m=1; for(int r=3;r>=0;r--){int s=g[r][LN[l][r]]; if(s==b||s==7)m++; else break;}
    t+=PAY[b][m];
  }
  return t;
}
double V[32]; int done[32];
// expected win of a respin given held mask
double value(int mask){
  if(done[mask]) return V[mask];
  int free[5],nf=0; for(int r=0;r<5;r++) if(!(mask>>r&1)) free[nf++]=r;
  double sum=0; long cnt=0; int st[5]={0}; int idx[5]={0};
  // enumerate free reels
  long total=1; for(int k=0;k<nf;k++) total*=L[free[k]];
  // accumulate outcome by new-wild mask to avoid recursion inside loop
  double byMask[32]={0}; long nBy[32]={0};
  for(long c=0;c<total;c++){
    long x=c; for(int k=0;k<nf;k++){st[free[k]]=x%L[free[k]]; x/=L[free[k]];}
    int nw; long w=win(st,mask,&nw); sum+=w; nBy[nw]++; cnt++;
  }
  double v=sum/cnt;
  for(int m=1;m<32;m++) if(nBy[m]) v += (double)nBy[m]/cnt * value(mask|m);
  done[mask]=1; V[mask]=v; return v;
}
int main(){
  for(int r=0;r<5;r++){if(scanf("%d",&L[r])!=1)return 1;for(int i=0;i<L[r];i++)if(scanf("%d",&S[r][i])!=1)return 1;}
  double base=0, resp=0; long n=0, hit=0, trig=0; int st[5]; long mx=0;
  long byMask[32]={0};
  for(st[0]=0;st[0]<L[0];st[0]++)for(st[1]=0;st[1]<L[1];st[1]++)for(st[2]=0;st[2]<L[2];st[2]++)for(st[3]=0;st[3]<L[3];st[3]++)for(st[4]=0;st[4]<L[4];st[4]++){
    int nw; long w=win(st,0,&nw); base+=w; if(w>0)hit++; if(nw){trig++; byMask[nw]++;} if(w>mx)mx=w; n++;
  }
  for(int m=1;m<32;m++) if(byMask[m]) resp += (double)byMask[m]*value(m);
  base/=n; resp/=n;
  printf("base %.4f%%  respins %.4f%%  TOTAL %.4f%%  hit %.4f  wild 1/%.1f  maxbase %ldx\n", base*10, resp*10, (base+resp)*10, (double)hit/n, (double)n/trig, mx/10);
}
