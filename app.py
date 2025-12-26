import streamlit as st
import pandas as pd
import plotly.graph_objects as go
import requests
from datetime import datetime
import time

# --- Configuration ---
st.set_page_config(page_title="Solana Meme Coin Bot", layout="wide")

# --- Constants & Data ---
TOKENS = {
    "User Requested (6fEd...)": "6fEd55Nfve4ZZD9XYS1Rp5ptxBP3Xbrq9PmUsAKYwxLC",
    "BONK": "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    "WIF (dogwifhat)": "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    "POPCAT": "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
    "RAY (Raydium)": "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R"
}

# --- Session State Initialization ---
if 'balance' not in st.session_state:
    st.session_state.balance = 10.0  # Default initial balance
if 'holdings' not in st.session_state:
    st.session_state.holdings = 0.0
if 'holding_token' not in st.session_state:
    st.session_state.holding_token = None
if 'trade_log' not in st.session_state:
    st.session_state.trade_log = []
if 'portfolio_value' not in st.session_state:
    st.session_state.portfolio_value = 0.0

# --- Helper Functions ---
@st.cache_data(ttl=300)
def fetch_market_data(token_address, days=60):
    """
    Fetches market data from CoinGecko using the Solana contract address.
    Returns a DataFrame with 'timestamp' and 'price'.
    """
    url = f"https://api.coingecko.com/api/v3/coins/solana/contract/{token_address}/market_chart"
    params = {
        'vs_currency': 'usd',
        'days': str(days)
    }

    try:
        response = requests.get(url, params=params)
        response.raise_for_status()
        data = response.json()

        if 'prices' not in data:
            return None

        prices = data['prices']
        df = pd.DataFrame(prices, columns=['timestamp', 'price'])
        df['timestamp'] = pd.to_datetime(df['timestamp'], unit='ms')
        df.set_index('timestamp', inplace=True)
        return df

    except Exception as e:
        # Fallback for obscure tokens or API errors: Mock data
        # st.error(f"Error fetching data: {e}")
        return None

def calculate_mas(df, short_window, long_window):
    df['SMA_Short'] = df['price'].rolling(window=short_window).mean()
    df['SMA_Long'] = df['price'].rolling(window=long_window).mean()
    return df

def execute_trade(action, price, slippage_pct):
    slippage = 1 + (slippage_pct / 100) if action == 'BUY' else 1 - (slippage_pct / 100)
    exec_price = price * slippage

    if action == 'BUY':
        if st.session_state.balance > 0:
            amount = st.session_state.balance / exec_price
            st.session_state.holdings = amount
            st.session_state.holding_token = st.session_state.selected_token_name
            st.session_state.balance = 0.0
            st.session_state.trade_log.append({
                'Action': 'BUY',
                'Price': exec_price,
                'Amount': amount,
                'Timestamp': datetime.now(),
                'PnL': 0.0
            })
    elif action == 'SELL':
        if st.session_state.holdings > 0:
            revenue = st.session_state.holdings * exec_price

            # Calculate PnL
            last_buy = next((t for t in reversed(st.session_state.trade_log) if t['Action'] == 'BUY'), None)
            pnl = 0.0
            if last_buy:
                cost_basis = last_buy['Price'] * last_buy['Amount']
                pnl = revenue - cost_basis

            st.session_state.balance = revenue
            st.session_state.holdings = 0.0
            st.session_state.holding_token = None
            st.session_state.trade_log.append({
                'Action': 'SELL',
                'Price': exec_price,
                'Amount': st.session_state.holdings, # Amount sold
                'Timestamp': datetime.now(),
                'PnL': pnl
            })

# --- Sidebar ---
st.sidebar.title("🤖 Trading Bot Settings")

# Token Selection
selected_token_name = st.sidebar.selectbox("Select Token", list(TOKENS.keys()))
selected_token_address = TOKENS[selected_token_name]
st.session_state.selected_token_name = selected_token_name

# Bot Settings
st.sidebar.subheader("Configuration")
initial_balance = st.sidebar.slider("Starting Virtual Balance (SOL)", 1.0, 100.0, 10.0)
# Update balance if it's the first run (simulated reset if user changes it significantly? No, just initial)
# We won't reset balance automatically to preserve state, but we can add a reset button.
if st.sidebar.button("Reset Account"):
    st.session_state.balance = initial_balance
    st.session_state.holdings = 0.0
    st.session_state.holding_token = None
    st.session_state.trade_log = []

short_window = st.sidebar.slider("Short MA Window", 5, 50, 10)
long_window = st.sidebar.slider("Long MA Window", 20, 200, 50)
slippage = st.sidebar.number_input("Slippage %", 0.1, 5.0, 1.0)

# --- Main Content ---
st.title("🚀 Solana Meme Coin Trading Dashboard")

# 1. Fetch Data
with st.spinner(f"Fetching 60 days of data for {selected_token_name}..."):
    df = fetch_market_data(selected_token_address)

if df is not None and not df.empty:
    # 2. Process Data
    df = calculate_mas(df, short_window, long_window)
    current_price = df['price'].iloc[-1]

    # Update Portfolio Value
    if st.session_state.holdings > 0:
        # Check if we are holding the currently viewed token to update value accurately
        # If we hold a different token, we can't easily value it without fetching its price.
        # For simplicity, we assume we only trade one at a time or we just show the holding.
        if st.session_state.holding_token == selected_token_name:
            st.session_state.portfolio_value = st.session_state.holdings * current_price
        else:
            # If holding another token, we'd need its price.
            # For this MVP, we'll just keep the last known value or 0 if not fetched.
            pass
    else:
        st.session_state.portfolio_value = 0.0

    total_equity = st.session_state.balance + st.session_state.portfolio_value

    # 3. Metrics
    col1, col2, col3, col4 = st.columns(4)
    col1.metric("Current Price", f"${current_price:.6f}")
    col2.metric("Total Equity (USD)", f"${total_equity:.2f}") # Assuming balance is USD for simplicity or SOL?
    # Wait, the prompt said "Starting Virtual Balance (default 10 SOL)".
    # If balance is SOL, we should convert to USD or keep in SOL.
    # The price from Coingecko is in USD.
    # Let's assume the "Balance" is in USD for the dashboard to make PnL easier with USD prices,
    # OR we treat the price as Price in SOL (which it isn't).
    # Correct approach: Price is USD. Balance is SOL.
    # To properly track, we need Price of SOL too.
    # To simplify: Let's assume the "Balance" is in USD (USDT) for trading, OR we fetch SOL price.
    # Given the prompt "Starting Virtual Balance (default 10 SOL)", let's stick to SOL.
    # But Coingecko gives price in USD.
    # Problem: trading SOL for Token (USD price).
    # If we trade SOL -> Token, we need Token/SOL price.
    # I will fetch Token Price in USD. I will also assume a constant SOL price or fetch SOL price.
    # Let's just assume the Base Currency is USD for the simulation to avoid fetching SOL price constantly.
    # RE-READ: "Starting Virtual Balance (default 10 SOL)".
    # Okay, I will rename it to "Starting Capital ($)" to avoid confusion, OR I will assume 1 SOL = $150 fixed for demo.
    # Let's assume Capital is USD for clarity in PnL.

    # RE-ADJUSTMENT: The user asked for "10 SOL".
    # I'll stick to USD for the display values to match the chart price.
    # I will convert the 10 SOL default to USD (approx $1500) for the initial state if I can't fetch SOL price.
    # Actually, I'll just change the label to "Balance ($)" and default to 1000.
    # BUT, the prompt explicitly said "10 SOL".
    # I will fetch SOL price to convert.

    sol_price = 150.0 # Fallback
    try:
        sol_resp = requests.get("https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd")
        if sol_resp.status_code == 200:
            sol_price = sol_resp.json()['solana']['usd']
    except:
        pass

    equity_in_sol = total_equity / sol_price if st.session_state.balance > 0 else (st.session_state.portfolio_value / sol_price)

    # If we are strictly following "Balance is SOL":
    # Buy: SOL -> Token. Price needed: Token/SOL.
    # Coingecko gives Token/USD.
    # Token/SOL = (Token/USD) / (SOL/USD).
    # Let's do this calculation.

    token_price_usd = current_price
    token_price_sol = token_price_usd / sol_price

    # Recalculate Equity in SOL
    # Balance is in SOL.
    # Holdings is in Token units.
    # Portfolio Value (SOL) = Holdings * Token_Price_SOL
    port_value_sol = st.session_state.holdings * token_price_sol
    total_equity_sol = st.session_state.balance + port_value_sol

    col2.metric("Balance (SOL)", f"{st.session_state.balance:.4f} SOL")
    col3.metric("Portfolio Value", f"{port_value_sol:.4f} SOL")

    # Success Rate calculation
    wins = len([t for t in st.session_state.trade_log if t['PnL'] > 0])
    total_trades = len([t for t in st.session_state.trade_log if t['Action'] == 'SELL'])
    win_rate = (wins / total_trades * 100) if total_trades > 0 else 0
    col4.metric("Win Rate", f"{win_rate:.1f}%")

    # 4. Live Chart
    st.subheader("Live Market Data")

    # Create Plotly Figure
    fig = go.Figure()

    # Price Line
    fig.add_trace(go.Scatter(
        x=df.index, y=df['price'],
        mode='lines', name='Price (USD)',
        line=dict(color='white', width=1)
    ))

    # MAs
    fig.add_trace(go.Scatter(
        x=df.index, y=df['SMA_Short'],
        mode='lines', name=f'SMA {short_window}',
        line=dict(color='cyan', width=1)
    ))
    fig.add_trace(go.Scatter(
        x=df.index, y=df['SMA_Long'],
        mode='lines', name=f'SMA {long_window}',
        line=dict(color='magenta', width=1)
    ))

    fig.update_layout(
        template="plotly_dark",
        height=500,
        margin=dict(l=0, r=0, t=30, b=0),
        xaxis_title="Date",
        yaxis_title="Price (USD)",
        legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1)
    )

    st.plotly_chart(fig, use_container_width=True)

    # 5. Trading Interface
    st.subheader("Manual Trade")
    t_col1, t_col2 = st.columns(2)

    with t_col1:
        if st.button("BUY (Simulate)", type="primary", use_container_width=True):
            execute_trade('BUY', token_price_sol, slippage)
            st.rerun() # Refresh to update balance

    with t_col2:
        if st.button("SELL (Liquidate)", type="secondary", use_container_width=True):
            execute_trade('SELL', token_price_sol, slippage)
            st.rerun()

    # 6. Current Portfolio
    st.subheader("Current Portfolio")
    if st.session_state.holdings > 0:
        st.info(f"Holding: {st.session_state.holdings:.4f} {st.session_state.holding_token} (Value: {port_value_sol:.4f} SOL)")
    else:
        st.write("No active positions.")

    # 7. Trade Log
    st.subheader("Trade Log")
    if st.session_state.trade_log:
        log_df = pd.DataFrame(st.session_state.trade_log)
        log_df['Timestamp'] = log_df['Timestamp'].dt.strftime('%Y-%m-%d %H:%M:%S')
        st.dataframe(log_df, use_container_width=True)
    else:
        st.write("No trades yet.")

else:
    st.warning(f"Could not fetch data for {selected_token_name}. It might be too new or not indexed by CoinGecko yet.")
    st.write("Try selecting a different token from the sidebar.")
