// Max possible score: RSI(3) + F&G(3) + 24h(3) + 7d(3) + day(1) = 13
function scoreSignal(data, config = {}) {
  const baseAmount   = config.baseAmount   ?? 300;
  const strongAmount = config.strongAmount ?? 550;

  let score = 0;
  const factors = [];

  // RSI-14 (0–3 pts)
  if (data.rsi != null) {
    if      (data.rsi < 25) { score += 3; factors.push(`RSI Extremely Oversold (${data.rsi.toFixed(1)})`); }
    else if (data.rsi < 35) { score += 2; factors.push(`RSI Oversold (${data.rsi.toFixed(1)})`); }
    else if (data.rsi < 45) { score += 1; factors.push(`RSI Below Midpoint (${data.rsi.toFixed(1)})`); }
  }

  // Fear & Greed (0–3 pts)
  if      (data.fearGreed < 20) { score += 3; factors.push(`Extreme Fear (F&G: ${data.fearGreed})`); }
  else if (data.fearGreed < 30) { score += 2; factors.push(`Fear (F&G: ${data.fearGreed})`); }
  else if (data.fearGreed < 40) { score += 1; factors.push(`Mild Fear (F&G: ${data.fearGreed})`); }

  // 24h drop (0–3 pts)
  if      (data.change24h < -10) { score += 3; factors.push(`Major 24h Drop (${data.change24h.toFixed(1)}%)`); }
  else if (data.change24h <  -5) { score += 2; factors.push(`Significant 24h Drop (${data.change24h.toFixed(1)}%)`); }
  else if (data.change24h <  -2) { score += 1; factors.push(`24h Dip (${data.change24h.toFixed(1)}%)`); }

  // 7d drop (0–3 pts)
  if      (data.change7d < -20) { score += 3; factors.push(`Major 7d Correction (${data.change7d.toFixed(1)}%)`); }
  else if (data.change7d < -10) { score += 2; factors.push(`7d Pullback (${data.change7d.toFixed(1)}%)`); }
  else if (data.change7d <  -5) { score += 1; factors.push(`7d Dip (${data.change7d.toFixed(1)}%)`); }

  // Day-of-week bonus: Tue=2, Wed=3 (0–1 pt)
  const day = new Date().getDay();
  if (day === 2 || day === 3) {
    score += 1;
    factors.push('Optimal Buy Day (Tue/Wed)');
  }

  let signal, amount;
  if      (score >= 6) { signal = 'STRONG BUY'; amount = strongAmount; }
  else if (score >= 3) { signal = 'BUY';         amount = baseAmount;  }
  else                 { signal = 'HOLD';         amount = 0;           }

  return { score, maxScore: 13, signal, amount, factors };
}

module.exports = { scoreSignal };
