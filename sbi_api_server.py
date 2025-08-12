"""
SBI Stock Prediction API Server
This server fetches real-time data from Yahoo Finance and serves it to the frontend
"""

import yfinance as yf
import pandas as pd
import numpy as np
from flask import Flask, jsonify
from flask_cors import CORS
from datetime import datetime, timedelta
import ta  # Technical Analysis library

app = Flask(__name__)
CORS(app)  # Enable CORS for all routes

@app.route('/api/sbi-data')
def get_sbi_data():
    try:
        # Fetch SBI stock data
        sbi = yf.Ticker("SBIN.NS")
        
        # Get historical data (3 months)
        hist = sbi.history(period="3mo")
        
        # Get current info
        info = sbi.info
        
        # Calculate technical indicators
        df = hist.copy()
        
        # RSI
        df['RSI'] = ta.momentum.RSIIndicator(df['Close'], window=14).rsi()
        
        # Moving Averages
        df['SMA_20'] = ta.trend.SMAIndicator(df['Close'], window=20).sma_indicator()
        df['SMA_50'] = ta.trend.SMAIndicator(df['Close'], window=50).sma_indicator()
        df['EMA_12'] = ta.trend.EMAIndicator(df['Close'], window=12).ema_indicator()
        df['EMA_26'] = ta.trend.EMAIndicator(df['Close'], window=26).ema_indicator()
        
        # MACD
        macd = ta.trend.MACD(df['Close'])
        df['MACD'] = macd.macd()
        df['MACD_Signal'] = macd.macd_signal()
        
        # Bollinger Bands
        bb = ta.volatility.BollingerBands(df['Close'])
        df['BB_Upper'] = bb.bollinger_hband()
        df['BB_Lower'] = bb.bollinger_lband()
        
        # ATR
        df['ATR'] = ta.volatility.AverageTrueRange(df['High'], df['Low'], df['Close']).average_true_range()
        
        # Get latest values
        latest = df.iloc[-1]
        recent_data = df.tail(20)
        
        # Calculate predictions
        avg_range = (recent_data['High'] - recent_data['Low']).mean()
        volatility = latest['ATR']
        current_price = latest['Close']
        
        # Prediction algorithm
        high_prediction = current_price + (avg_range * 0.6) + (volatility * 0.8)
        low_prediction = current_price - (avg_range * 0.6) - (volatility * 0.8)
        
        # Adjust based on trend
        trend = 1 if latest['SMA_20'] > latest['SMA_50'] else -1
        high_prediction += (avg_range * 0.2 * trend)
        low_prediction += (avg_range * 0.1 * trend)
        
        # RSI adjustment
        confidence = 50
        if latest['RSI'] > 70:
            high_prediction *= 0.98
            confidence -= 10
        elif latest['RSI'] < 30:
            low_prediction *= 1.02
            confidence -= 10
        else:
            confidence += 10
            
        # Bollinger Bands adjustment
        if current_price > latest['BB_Upper']:
            high_prediction = min(high_prediction, current_price * 1.01)
        elif current_price < latest['BB_Lower']:
            low_prediction = max(low_prediction, current_price * 0.99)
        else:
            confidence += 10
            
        # Support and Resistance
        support = recent_data['Low'].min()
        resistance = recent_data['High'].max()
        high_prediction = min(high_prediction, resistance * 1.02)
        low_prediction = max(low_prediction, support * 0.98)
        
        # MACD signal
        if latest['MACD'] > latest['MACD_Signal']:
            confidence += 5
        else:
            confidence -= 5
            
        confidence = max(30, min(85, confidence + 40))
        
        # Prepare response
        response_data = {
            'current': {
                'price': float(current_price),
                'previousClose': float(df.iloc[-2]['Close']),
                'dayHigh': float(latest['High']),
                'dayLow': float(latest['Low']),
                'volume': int(latest['Volume'])
            },
            'predictions': {
                'high': float(high_prediction),
                'low': float(low_prediction),
                'confidence': int(confidence)
            },
            'indicators': {
                'rsi': float(latest['RSI']),
                'sma20': float(latest['SMA_20']),
                'sma50': float(latest['SMA_50']),
                'macd': float(latest['MACD']),
                'macdSignal': float(latest['MACD_Signal']),
                'bollingerUpper': float(latest['BB_Upper']),
                'bollingerLower': float(latest['BB_Lower']),
                'atr': float(latest['ATR']),
                'support': float(support),
                'resistance': float(resistance)
            },
            'historical': [
                {
                    'date': date.isoformat(),
                    'open': float(row['Open']),
                    'high': float(row['High']),
                    'low': float(row['Low']),
                    'close': float(row['Close']),
                    'volume': int(row['Volume'])
                }
                for date, row in df.tail(30).iterrows()
            ],
            'timestamp': datetime.now().isoformat()
        }
        
        return jsonify(response_data)
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/health')
def health_check():
    return jsonify({'status': 'healthy'})

if __name__ == '__main__':
    print("Starting SBI Stock Prediction API Server...")
    print("Server will run on http://localhost:5000")
    print("API endpoint: http://localhost:5000/api/sbi-data")
    app.run(debug=True, port=5000)