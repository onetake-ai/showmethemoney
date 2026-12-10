// The "Attitudes of Wealth" declarations from T. Harv Eker's Millionaire Mind Intensive, one shown each day. The
// same declaration stays all day (local time) and the next one comes the following day, round the list.

export const DECLARATIONS = [
  // Winning the "money" game
  'I am an excellent money manager.',
  'I always pay myself first.',
  'I put money into my financial freedom fund every day.',
  'My money works hard for me and makes me more and more money.',
  'I earn enough passive income to pay for my desired lifestyle.',
  'I am financially free. I work because I choose to, not because I have to.',
  'My part-time business is managing and investing my money, and creating passive income streams.',
  // Winning the "mind" game
  'I create my life. I create the exact amount of my financial success.',
  'I play the money game to win. My intention is to create wealth and abundance.',
  'I admire and model rich and successful people.',
  'I believe money is important, money is freedom, and money makes life more enjoyable.',
  'I get rich doing what I love.',
  'I deserve to be rich because I add value to other people\'s lives.',
  'I am a generous giver and an excellent receiver.',
  'I am truly grateful for all the money I have now.',
  'Lucrative opportunities always come my way.',
  'My capacity to earn, hold and grow money expands day-by-day.',
];

// Days since 1 January 1970 in local time, so the declaration changes at local midnight
const localDay = d => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

export function declarationOfTheDay(date = new Date()) {
  return DECLARATIONS[localDay(date) % DECLARATIONS.length];
}
