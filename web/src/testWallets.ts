/** Our own wallets. Their bets are checks, not players, and the bet feed marks them "тест". Add new test wallets here. */
export const TEST_WALLETS = new Set([
  '0xc8f7f7f5ba4c1484dcfb226045d19ca65b60113276020b4341210cf21fb7453a', // admin
  '0xf0df03b1f4183a1aac150cbb35068879fa664c5d8cf408892bf3c6e9e452143f', // checks of the live site
  '0x9c5bf8ab34ec11468c2dbc354c2c1f6a93bb1fbb6a37578263aef0dcbf2c54f5', // checks of the seven slots
  // browser tests before PR 14
  '0xdca92af25d3f75dad28887ad5dee8bb841f79454ed36ec9eaf160f44a9054586',
  '0x208816bf9f6eac42aac7f29d78344b1bc5301f87cb2fb60c63b4599a6c0d734d',
  '0x6c507668cca66456fed31fef69d3b6a87004897993c65ce7d28b76ef808d2e6f',
]);
