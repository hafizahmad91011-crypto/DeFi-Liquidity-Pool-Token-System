import { Buffer } from "buffer";
window.Buffer = Buffer;

import React, { useState } from 'react';
import {
  Container,
  Box,
  Typography,
  AppBar,
  Toolbar,
  CssBaseline,
  createTheme,
  ThemeProvider
} from '@mui/material';
import { Toaster } from 'react-hot-toast';
import SwapHorizontalCircleIcon from '@mui/icons-material/SwapHorizontalCircle';
import WalletConnect from './components/WalletConnect';
import TokenSwap from './components/TokenSwap';
import ContractInfo from './components/ContractInfo';

// Create theme
const theme = createTheme({
  palette: {
    primary: {
      main: '#3f51b5',
    },
    secondary: {
      main: '#f50057',
    },
    background: {
      default: '#f5f5f5',
    },
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
  },
});

function App() {
  const [account, setAccount] = useState(null);

  const handleConnect = (connectedAccount) => {
    setAccount(connectedAccount);
  };

  const handleDisconnect = () => {
    setAccount(null);
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box sx={{ flexGrow: 1 }}>
        <AppBar position="static">
          <Toolbar>
            <SwapHorizontalCircleIcon sx={{ mr: 2 }} />
            <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
              Uniswap Multihop Swapper
            </Typography>
            {account && (
              <Typography variant="body2">
                Connected: {account.slice(0, 6)}...{account.slice(-4)}
              </Typography>
            )}
          </Toolbar>
        </AppBar>

        <Container maxWidth="md" sx={{ mt: 4, mb: 4 }}>
          <Box sx={{ mb: 4 }}>
            <Typography variant="h4" gutterBottom align="center">
              Decentralized Token Swapper
            </Typography>
            <Typography variant="body1" color="textSecondary" align="center" gutterBottom>
              Swap tokens seamlessly using your deployed Uniswap contract
            </Typography>
          </Box>

          <Box display="grid" gridTemplateColumns={{ xs: '1fr', md: '1fr 1fr' }} gap={3}>
            {/* Left Column */}
            <Box>
              <WalletConnect 
                onConnect={handleConnect}
                onDisconnect={handleDisconnect}
              />
              <ContractInfo />
            </Box>

            {/* Right Column */}
            <Box>
              <TokenSwap />
            </Box>
          </Box>

          <Box mt={4} p={2} bgcolor="background.paper" borderRadius={1}>
            <Typography variant="body2" color="textSecondary" align="center" gutterBottom>
              ⚠️ This is a testnet application. Use only test tokens.
              <br />
              Contract deployed at: 0x32A51626c28F9cF9119D3f133c41E7C208065E57
            </Typography>
          </Box>
        </Container>
      </Box>

      <Toaster 
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#363636',
            color: '#fff',
          },
        }}
      />
    </ThemeProvider>
  );
}

export default App;