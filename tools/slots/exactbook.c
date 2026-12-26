// Exact RTP for the book slot: enumerates every combination of reel stops.
#include <stdio.h>
#include <stdlib.h>
int PAY[9][6]={{0,0,0,5,25,100},{0,0,0,5,25,100},{0,0,0,5,25,100},{0,0,0,5,40,150},{0,0,0,5,40,150},{0,0,5,30,100,750},{0,0,5,30,100,750},{0,0,5,40,400,2000},{0,0,10,100,1000,5000}};
int SC[6]={0,0,0,2,20,200};
int LN[10][5]={{1,1,1,1,1},{0,0,0,0,0},{2,2,2,2,2},{0,1,2,1,0},{2,1,0,1,2},{1,2,2,2,1},{1,0,0,0,1},{2,2,1,0,0},{0,0,1,2,2},{2,1,1,1,0}};
int S[5][64],L[5];
int main(){
  for(int r=0;r<5;r++){scanf("%d",&L[r]);for(int i=0;i<L[r];i++)scanf("%d",&S[r][i]);}
  double tot=0, base=0, p3=0, ex[9]={0}; long long n=0; long long hit=0;
  int g[5][3]; int a[5];
  for(a[0]=0;a[0]<L[0];a[0]++)for(a[1]=0;a[1]<L[1];a[1]++)for(a[2]=0;a[2]<L[2];a[2]++)for(a[3]=0;a[3]<L[3];a[3]++)for(a[4]=0;a[4]<L[4];a[4]++){
    int books=0; int has[5][10]={{0}};
    for(int r=0;r<5;r++)for(int i=0;i<3;i++){int s=S[r][(a[r]+i)%L[r]];g[r][i]=s;if(s==9)books++;has[r][s]=1;}
    long w=0;
    for(int l=0;l<10;l++){int sym=-1,c=0;for(int r=0;r<5;r++){int s=g[r][LN[l][r]];if(s==9){c++;continue;}if(sym<0){sym=s;c++;continue;}if(s==sym){c++;continue;}break;}
      if(sym>=0)w+=PAY[sym][c];}
    double wb=w/10.0+SC[books>5?5:books];
    base+=wb; if(wb>0)hit++; if(books>=3)p3+=1;
    for(int sp=0;sp<9;sp++){int c=0;for(int r=0;r<5;r++)c+=has[r][sp];ex[sp]+=PAY[sp][c];}
    n++;
  }
  base/=n;p3/=n;
  // expected spins with retrigger: state (done,left); retrig if done+left+10<=50 (done counted after spin)
  // simulate with DP over done count
  double P[52][52]={{0}}; P[0][10]=1; double es=0;
  for(int d=0;d<50;d++)for(int lf=1;lf<=50;lf++){double pr=P[d][lf];if(pr==0)continue;es+=pr;
    int nd=d+1,nl=lf-1; if(nd+nl+10<=50){P[nd][nl+10]+=pr*p3;P[nd][nl]+=pr*(1-p3);}else P[nd][nl]+=pr;}
  double fs1=0; for(int sp=0;sp<9;sp++) fs1+=(ex[sp]/n)*10/10.0/9; // expand: pay*10 lines /10 -> x total
  double perSpin=base+fs1; // a free spin = base-like win + expansion
  double fsround=es*perSpin;
  // bonus buy: 15 spins, expanding symbol without the ace (4) and the owl (7), price 100x
  double Q[52][52]={{0}}; Q[0][15]=1; double eb=0;
  for(int d=0;d<50;d++)for(int lf=1;lf<=50;lf++){double pr=Q[d][lf];if(pr==0)continue;eb+=pr;
    int nd=d+1,nl=lf-1; if(nd+nl+10<=50){Q[nd][nl+10]+=pr*p3;Q[nd][nl]+=pr*(1-p3);}else Q[nd][nl]+=pr;}
  double fb=0; for(int sp=0;sp<9;sp++) if(sp!=4&&sp!=7) fb+=(ex[sp]/n)/7;
  printf("bonus buy: E[spins] %.3f  EV %.4fx  RTP %.4f%% at 100x\n",eb,eb*(base+fb),eb*(base+fb));
  printf("base %.4f%%  p3 1/%.1f  E[spins] %.3f  fs/round %.4fx  fs RTP %.4f%%  TOTAL %.4f%%  hit %.4f\n",base*100,1/p3,es,fsround,p3*fsround*100,(base+p3*fsround)*100,(double)hit/n);
}
