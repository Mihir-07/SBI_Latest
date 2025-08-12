const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());

const PORT = 3000;

// Fetch from Yahoo Finance - Most reliable source
async function getYahooData() {
    try {
        const url = 'https://query1.finance.yahoo.com/v8/finance/chart/SBIN.NS';
        const response = await axios.get(url, {
            params: {
                interval: '1d',
                range: '1mo'
            },
            headers: {
                'User-Agent': 'Mozilla/5.0'
            }
        });
        
        const result = response.data.chart.result[0];
        const meta = result.meta;
        const quotes = result.indicators.quote[0];
        const timestamps = result.timestamp;
        
        // Get last 20 days of data
        const recentData = [];
        for (let i = Math.max(0, timestamps.length - 20); i < timestamps.length; i++) {
            if (quotes.close[i]) {
                recentData.push({
                    high: quotes.high[i],
                    low: quotes.low[i],
                    close: quotes.close[i]
                });
            }
        }
        
        return {
            currentPrice: meta.regularMarketPrice,
            previousClose: meta.previousClose,
            dayHigh: meta.regularMarketDayHigh,
            dayLow: meta.regularMarketDayLow,
            recentData: recentData,
            source: 'Yahoo Finance'
        };
    } catch (error) {
        console.error('Yahoo Finance error:', error.message);
        return null;
    }
}

// Calculate tomorrow's prediction based on historical patterns
function calculatePrediction(currentPrice, recentData) {
    if (!recentData || recentData.length === 0) {
        // Simple 1.5% range if no data
        return {
            high: currentPrice * 1.015,
            low: currentPrice * 0.985,
            confidence: 60
        };
    }
    
    // Calculate average daily range
    let totalRange = 0;
    for (let i = 0; i < recentData.length; i++) {
        totalRange += (recentData[i].high - recentData[i].low);
    }
    const avgRange = totalRange / recentData.length;
    
    // Calculate trend (simple)
    const oldPrice = recentData[0].close;
    const trend = (currentPrice - oldPrice) / oldPrice;
    
    // Base prediction on average range
    let predictedHigh = currentPrice + (avgRange * 0.7);
    let predictedLow = currentPrice - (avgRange * 0.7);
    
    // Adjust for trend
    if (trend > 0) {
        predictedHigh += avgRange * 0.2;
    } else {
        predictedLow -= avgRange * 0.2;
    }
    
    // Calculate confidence based on data consistency
    let confidence = 70;
    if (recentData.length >= 20) confidence += 10;
    if (Math.abs(trend) < 0.05) confidence += 5; // Stable trend
    
    return {
        high: Math.round(predictedHigh * 100) / 100,
        low: Math.round(predictedLow * 100) / 100,
        confidence: Math.min(85, confidence)
    };
}

// API endpoint
app.get('/api/sbi-stock', async (req, res) => {
    try {
        // Get data from Yahoo Finance
        const data = await getYahooData();
        
        if (!data || !data.currentPrice) {
            // Fallback values if API fails
            return res.json({
                currentPrice: 822.40,
                previousClose: 820.50,
                dayHigh: 825.00,
                dayLow: 819.00,
                predictions: {
                    high: 834.50,
                    low: 810.30,
                    confidence: 60
                },
                sources: ['Fallback Data'],
                message: 'Using fallback data. Live API temporarily unavailable.'
            });
        }
        
        // Calculate predictions
        const predictions = calculatePrediction(data.currentPrice, data.recentData);
        
        // Send response
        res.json({
            currentPrice: data.currentPrice,
            previousClose: data.previousClose,
            dayHigh: data.dayHigh,
            dayLow: data.dayLow,
            predictions: predictions,
            sources: [data.source],
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('Server error:', error);
        res.status(500).json({
            error: 'Failed to fetch data',
            message: error.message
        });
    }
});

app.listen(PORT, () => {
    console.log(`
SBI Stock Server Running
------------------------
URL: http://localhost:${PORT}/api/sbi-stock
Data Source: Yahoo Finance (NSE)
    `);
});