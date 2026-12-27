#!/bin/bash
# RTP of all seven slots: ./run.sh [rounds per game, default 1e9]; four processes at a time, averages the seeds.
cd "$(dirname "$0")"; node gen.mjs; gcc -O3 -march=native -w -o /tmp/seven-sim sim.c -lm
N=${1:-1000000000}
for g in pearl honey fjord caravan gelato cats tea; do
  for s in 1 2 3 4; do echo "$g $((N/4)) 10$s"; [ $g = caravan ] || echo "$g $((N/80)) 20$s buy"; done
done | xargs -P 4 -L 1 /tmp/seven-sim | sort
