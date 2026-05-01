const axios = require('axios');

const COINGECKO = 'https://api.coingecko.com/api/v3';
const FNG_URL   = 'https://api.alternative.me/fng/';

const http = axios.create({
  timeout: 20000,
  headers: {
    'User-Agent': 'BTC-Advisor/1.0',
    'Accept': 'application/json',
  },
});

async function fetchCurrentPrice() {
  const res = await http.get(`${COINGECKO}/simple/price`, {
    params: {
      ids: 'bitcoin',
      vs_currencies: 'usd',
      include_24hr_change: 'true',
    },
  });
  const btc = res.data.bitcoin;
  return {
    price: btc.usd,
    change24h: btc.usd_24h_change ?? 0,
  };
}

async function fetchHourlyPrices() {
  // days=7 returns hourly granularity (~168 data points)
  const res = await http.get(`${COINGECKO}/coins/bitcoin/market_chart`, {
    params: { vs_currency: 'usd', days: '7' },
  });
  return res.data.prices.map(([, price]) => price);
}

async function fetchFearAndGreed() {
  const res = await http.get(FNG_URL, { params: { limit: 1 } });
  const item = res.data.data[0];
  return {
    value: parseInt(item.value, 10),
    classification: item.value_classification,
  };
}

// Wilder's smoothed RSI-14
function calculateRSI(prices, period = 14) {
  if (prices.length < period + 1) return null;

  // Use last 60 prices for a stable result
  const recent = prices.slice(-Math.min(60, prices.length));
  const changes = recent.slice(1).map((p, i) => p - recent[i]);

  let avgGain = 0, avgLoss = 0;
  for (let i = 0; i < period; i++) {
    if (changes[i] > 0) avgGain += changes[i];
    else avgLoss += -changes[i];
  }
  avgGain /= period;
  avgLoss /= period;

  for (let i = period; i < changes.length; i++) {
    const gain = changes[i] > 0 ? changes[i] : 0;
    const loss = changes[i] < 0 ? -changes[i] : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
  }

  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return parseFloat((100 - 100 / (1 + rs)).toFixed(2));
}

async function fetchAllData() {
  const [priceData, hourlyPrices, fng] = await Promise.all([
    fetchCurrentPrice(),
    fetchHourlyPrices(),
    fetchFearAndGreed(),
  ]);

  // 7d change from historical data
  const oldest = hourlyPrices[0];
  const newest = hourlyPrices[hourlyPrices.length - 1];
  const change7d = parseFloat(((newest - oldest) / oldest * 100).toFixed(2));

  const rsi = calculateRSI(hourlyPrices);

  return {
    price:           priceData.price,
    change24h:       parseFloat(priceData.change24h.toFixed(2)),
    change7d,
    rsi,
    fearGreed:       fng.value,
    fearGreedLabel:  fng.classification,
    timestamp:       Date.now(),
  };
}

module.exports = { fetchAllData };
