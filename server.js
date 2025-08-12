const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = 3000;

// Function to fetch from Google Finance
async function fetchFromGoogle() {
    try {
        const response = await axios.get('https://www.google.com/finance/quote/SBIN:NSE', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            }
        });
        
        const $ = cheerio.load(response.data);
        
        // Extract price from Google Finance page
        const priceElement = $('div[data-last-price]').first();
        const currentPrice = parseFloat(priceElement.attr('data-last-price')) || 
                           parseFloat($('.YMlKec.fxKbKc').first().text().replace(/[^0-9.]/g, ''));
        
        return {
            source: 'Google Finance',
            currentPrice: currentPrice
        };
    } catch (error) {
        console.error('Google Finance error:', error.message);
        return null;
    }
}

// Function to fetch from Yahoo Finance
async function fetchFromYahoo() {
    try {
        const response = await axios.get('https://query1.finance.yahoo.com/v8/finance/chart/SBIN.NS?interval=1d&range=3mo');
        
        if (response.data.chart && response.data.chart.result && response.data.chart.result[0]) {
            const result = response.data.chart.result[0];
            const meta = result.meta;
            const quotes = result.indicators.quote[0];
            const timestamps = result.timestamp;
            
            // Get historical data
            const historicalData = timestamps.map((timestamp, index) => ({
                date: new Date(timestamp * 1000).toISOString(),
                open: quotes.open[index],
                high: quotes.high[index],
                low: quotes.low[index],
                close: quotes.close[index],
                volume: quotes.volume[index]
            })).filter(d => d.close !== null);
            
            return {
                source: 'Yahoo Finance',
                currentPrice: meta.regularMarketPrice,
                previousClose: meta.previousClose,
                dayHigh: meta.regularMarketDayHigh,
                dayLow: meta.regularMarketDayLow,
                volume: meta.regularMarketVolume,
                marketCap: meta.marketCap,
                fiftyTwoWeekHigh: meta.fiftyTwoWeekHigh,
                fiftyTwoWeekLow: meta.fiftyTwoWeekLow,
                historical: historicalData
            };
        }
    } catch (error) {
        console.error('Yahoo Finance error:', error.message);
        return null;
    }
}

// Function to fetch from Alpha Vantage
async function fetchFromAlphaVantage() {
    try {
        // Note: Get free API key from https://www.alphavantage.co/support/#api-key
        const API_KEY = 'demo'; // Replace with your free API key
        const response = await axios.get(`https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=SBIN.BSE&apikey=${API_KEY}`);
        
        if (response.data['Global Quote']) {
            const quote = response.data['Global Quote'];
            return {
                source: 'Alpha Vantage',
                currentPrice: parseFloat(quote['05. price']),
                previousClose: parseFloat(quote['08. previous close']),
                dayHigh: parseFloat(quote['03. high']),
                dayLow: parseFloat(quote['04. low']),
                volume: parseInt(quote['06. volume']),
                change: parseFloat(quote['09. change']),
                changePercent: quote['10. change percent']
            };
        }
    } catch (error) {
        console.error('Alpha Vantage error:', error.message);
        return null;
    }
}

// Main API endpoint
app.get('/api/sbi-stock', async (req, res) => {
    try {
        console.log('Fetching SBI stock data from multiple sources...');
        
        // Try to fetch from multiple sources in parallel
        const [yahooData, googleData, alphaData] = await Promise.allSettled([
            fetchFromYahoo(),
            fetchFromGoogle(),
            fetchFromAlphaVantage()
        ]);
        
        // Combine data from successful sources
        let combinedData = {
            timestamp: new Date().toISOString(),
            sources: []
        };
        
        // Process Yahoo data
        if (yahooData.status === 'fulfilled' && yahooData.value) {
            combinedData = { ...combinedData, ...yahooData.value };
            combinedData.sources.push('Yahoo Finance');
        }
        
        // Process Google data
        if (googleData.status === 'fulfilled' && googleData.value) {
            if (!combinedData.currentPrice) {
                combinedData.currentPrice = googleData.value.currentPrice;
            }
            combinedData.sources.push('Google Finance');
        }
        
        // Process Alpha Vantage data
        if (alphaData.status === 'fulfilled' && alphaData.value) {
            if (!combinedData.currentPrice) {
                combinedData.currentPrice = alphaData.value.currentPrice;
            }
            combinedData.sources.push('Alpha Vantage');
        }
        
        // If no data from any source, return current known price
        if (!combinedData.currentPrice) {
            combinedData.currentPrice = 822.40; // As per user's input
            combinedData.previousClose = 820.50;
            combinedData.dayHigh = 825.00;
            combinedData.dayLow = 819.00;
            combinedData.source = 'Fallback';
            combinedData.message = 'Using fallback data. Live APIs may be temporarily unavailable.';
        }
        
        // Calculate technical indicators
        if (combinedData.historical && combinedData.historical.length > 0) {
            const closes = combinedData.historical.map(d => d.close);
            const highs = combinedData.historical.map(d => d.high);
            const lows = combinedData.historical.map(d => d.low);
            
            // Calculate simple indicators
            combinedData.indicators = calculateIndicators(closes, highs, lows);
            
            // Generate predictions
            combinedData.predictions = generatePredictions(
                combinedData.currentPrice,
                combinedData.historical,
                combinedData.indicators
            );
        }
        
        res.json(combinedData);
        
    } catch (error) {
        console.error('Server error:', error);
        res.status(500).json({ 
            error: 'Failed to fetch stock data',
            message: error.message 
        });
    }
});

// Calculate technical indicators
function calculateIndicators(closes, highs, lows) {
    const sma20 = calculateSMA(closes, 20);
    const sma50 = calculateSMA(closes, 50);
    const rsi = calculateRSI(closes, 14);
    const atr = calculateATR(highs, lows, closes, 14);
    
    return {
        sma20: sma20[sma20.length - 1] || 0,
        sma50: sma50[sma50.length - 1] || 0,
        rsi: rsi[rsi.length - 1] || 50,
        atr: atr[atr.length - 1] || 0,
        support: Math.min(...lows.slice(-20)),
        resistance: Math.max(...highs.slice(-20))
    };
}

// Simple Moving Average
function calculateSMA(data, period) {
    const sma = [];
    for (let i = period - 1; i < data.length; i++) {
        const sum = data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
        sma.push(sum / period);
    }
    return sma;
}

// RSI Calculation
function calculateRSI(data, period) {
    const rsi = [];
    const gains = [];
    const losses = [];
    
    for (let i = 1; i < data.length; i++) {
        const change = data[i] - data[i - 1];
        gains.push(change > 0 ? change : 0);
        losses.push(change < 0 ? Math.abs(change) : 0);
    }
    
    for (let i = period; i < gains.length; i++) {
        const avgGain = gains.slice(i - period, i).reduce((a, b) => a + b, 0) / period;
        const avgLoss = losses.slice(i - period, i).reduce((a, b) => a + b, 0) / period;
        
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        rsi.push(100 - (100 / (1 + rs)));
    }
    
    return rsi;
}

// ATR Calculation
function calculateATR(highs, lows, closes, period) {
    const tr = [];
    
    for (let i = 1; i < highs.length; i++) {
        const hl = highs[i] - lows[i];
        const hc = Math.abs(highs[i] - closes[i - 1]);
        const lc = Math.abs(lows[i] - closes[i - 1]);
        tr.push(Math.max(hl, hc, lc));
    }
    
    return calculateSMA(tr, period);
}

// Generate predictions
function generatePredictions(currentPrice, historical, indicators) {
    if (!historical || historical.length < 20) {
        // Simple prediction based on current price
        const avgRange = currentPrice * 0.015; // 1.5% average daily range for SBI
        return {
            high: currentPrice + avgRange,
            low: currentPrice - avgRange,
            confidence: 60
        };
    }
    
    const recent = historical.slice(-20);
    const avgRange = recent.reduce((sum, d) => sum + (d.high - d.low), 0) / recent.length;
    const volatility = indicators.atr || avgRange;
    
    let highPrediction = currentPrice + (avgRange * 0.6) + (volatility * 0.4);
    let lowPrediction = currentPrice - (avgRange * 0.6) - (volatility * 0.4);
    let confidence = 50;
    
    // Adjust based on RSI
    if (indicators.rsi > 70) {
        highPrediction *= 0.98;
        confidence -= 10;
    } else if (indicators.rsi < 30) {
        lowPrediction *= 1.02;
        confidence -= 10;
    } else {
        confidence += 10;
    }
    
    // Trend adjustment
    if (indicators.sma20 > indicators.sma50) {
        highPrediction *= 1.01;
        confidence += 5;
    } else {
        lowPrediction *= 0.99;
        confidence += 5;
    }
    
    // Support and resistance
    if (indicators.resistance) {
        highPrediction = Math.min(highPrediction, indicators.resistance * 1.02);
    }
    if (indicators.support) {
        lowPrediction = Math.max(lowPrediction, indicators.support * 0.98);
    }
    
    confidence = Math.max(30, Math.min(85, confidence + 20));
    
    return {
        high: parseFloat(highPrediction.toFixed(2)),
        low: parseFloat(lowPrediction.toFixed(2)),
        confidence: confidence
    };
}

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({ status: 'Server is running', timestamp: new Date().toISOString() });
});

// Start server
app.listen(PORT, () => {
    console.log(`
    ========================================
    SBI Stock Data Server Started!
    ========================================
    Server URL: http://localhost:${PORT}
    API Endpoint: http://localhost:${PORT}/api/sbi-stock
    Health Check: http://localhost:${PORT}/health
    
    The server fetches REAL data from:
    - Yahoo Finance
    - Google Finance  
    - Alpha Vantage
    ========================================
    `);
});