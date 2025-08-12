# SBI Stock Predictor

A personal-use web application that predicts tomorrow's high and low prices for SBI (State Bank of India) stock using technical analysis and multiple data sources.

## Features

- Real-time stock data with automatic updates
- Tomorrow's high/low predictions with confidence scores
- 8+ Technical indicators (RSI, SMA, MACD, ATR, etc.)
- Interactive price charts
- Beautiful gradient UI design

## Quick Start (Frontend Only)

1. Simply open `sbi-predictor.html` in your web browser
2. The application will display predictions using simulated data
3. Predictions update automatically every minute

## For Real-Time Data (Optional)

To get actual live data from Yahoo Finance, you need to run the Python API server:

### Setup

1. Install Python 3.8 or higher
2. Install required packages:
   ```bash
   pip install -r requirements.txt
   ```

### Run the API Server

```bash
python sbi_api_server.py
```

The server will start on `http://localhost:5000`

### Update the HTML

To use the real API, edit `sbi-predictor.html` and modify line 446:

Change from:
```javascript
// Method 1: Use mock/demo data immediately for testing
data = generateMockData();
```

To:
```javascript
// Method 1: Fetch from local API server
const apiResponse = await fetch('http://localhost:5000/api/sbi-data');
if (apiResponse.ok) {
    const apiData = await apiResponse.json();
    // Transform API data to match expected format
    data = transformApiData(apiData);
} else {
    data = generateMockData();
}
```

## How Predictions Work

The algorithm combines multiple technical analysis factors:

1. **Historical Patterns**: Analyzes average daily ranges over the past 20 days
2. **Volatility (ATR)**: Uses Average True Range to estimate price movement
3. **Trend Analysis**: SMA crossovers indicate bullish/bearish trends
4. **RSI**: Identifies overbought/oversold conditions
5. **Bollinger Bands**: Sets probable price boundaries
6. **MACD**: Momentum and trend strength
7. **Support/Resistance**: Historical price levels
8. **Pattern Recognition**: Recent weekly patterns

## Disclaimer

**IMPORTANT**: This tool is for educational and personal use only. Stock market predictions are inherently uncertain. Never make investment decisions based solely on these predictions. Always:

- Do your own research
- Consult with financial advisors
- Consider multiple sources of information
- Understand that past performance doesn't guarantee future results

## Technical Stack

- **Frontend**: HTML5, CSS3, JavaScript (Vanilla)
- **Charts**: Chart.js
- **Backend** (Optional): Python, Flask, yfinance
- **Data Sources**: Yahoo Finance, Technical Indicators

## Browser Compatibility

Works on all modern browsers:
- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

## License

For personal use only. Not for commercial distribution.