import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Chip,
  Typography,
  Card,
  CardContent,
  Alert,
  CircularProgress
} from '@mui/material';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import LogoutIcon from '@mui/icons-material/Logout';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { web3Service } from '../utils/web3.js';
import toast from 'react-hot-toast';

const WalletConnect = ({ onConnect, onDisconnect }) => {
  const [isConnecting, setIsConnecting] = useState(false);
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [ethBalance, setEthBalance] = useState('0');
  const [hasMetaMask, setHasMetaMask] = useState(false);

  useEffect(() => {
    checkMetaMask();
    // Check if already connected
    if (web3Service.account) {
      setAccount(web3Service.account);
      setChainId(web3Service.chainId);
      updateBalance();
    }
  }, []);

  const checkMetaMask = async () => {
    try {
      const hasMM = await web3Service.checkMetaMask();
      setHasMetaMask(hasMM);
      if (!hasMM) {
        console.log('MetaMask not available - showing install prompt');
      }
    } catch (error) {
      console.error('Error checking MetaMask:', error);
      setHasMetaMask(false);
    }
  };

  const updateBalance = async () => {
    const balance = await web3Service.getEthBalance();
    setEthBalance(parseFloat(balance).toFixed(4));
  };

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const result = await web3Service.connectWallet();
      
      if (result.success) {
        setAccount(result.account);
        setChainId(result.chainId);
        await updateBalance();
        
        // Check if on Sepolia
        if (!web3Service.isSepoliaNetwork()) {
          toast.error('Please switch to Sepolia network');
        }
        
        toast.success('Wallet connected successfully!');
        if (onConnect) onConnect(result.account);
      } else {
        toast.error(`Connection failed: ${result.error}`);
      }
    } catch (error) {
      toast.error(`Error: ${error.message}`);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    web3Service.disconnect();
    setAccount(null);
    setChainId(null);
    setEthBalance('0');
    toast.success('Wallet disconnected');
    if (onDisconnect) onDisconnect();
  };

  const handleSwitchNetwork = async () => {
    try {
      const switched = await web3Service.switchToSepolia();
      if (switched) {
        toast.success('Switched to Sepolia network');
        setChainId(web3Service.chainId);
      } else {
        toast.error('Failed to switch network');
      }
    } catch (error) {
      toast.error(`Network switch failed: ${error.message}`);
    }
  };

  const getNetworkName = () => {
    if (!chainId) return 'Not Connected';
    
    switch (chainId) {
      case '0xaa36a7':
      case '11155111':
        return 'Sepolia';
      case '0x1':
        return 'Mainnet';
      case '0x5':
        return 'Goerli';
      default:
        return `Chain ${chainId}`;
    }
  };

  const isOnSepolia = web3Service.isSepoliaNetwork();

  if (!hasMetaMask) {
    return (
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            MetaMask not detected. Please install MetaMask to use this dApp.
          </Alert>
          <Button
            variant="contained"
            color="warning"
            href="https://metamask.io/download/"
            target="_blank"
            rel="noopener noreferrer"
            startIcon={<AccountBalanceWalletIcon />}
            fullWidth
          >
            Install MetaMask
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h6" component="h2">
            Wallet Connection
          </Typography>
          
          <Chip
            label={getNetworkName()}
            color={isOnSepolia ? "success" : "error"}
            size="small"
          />
        </Box>

        {!account ? (
          <Box>
            <Alert severity="info" sx={{ mb: 2 }}>
              Connect your MetaMask wallet to start swapping tokens
            </Alert>
            <Button
              variant="contained"
              color="primary"
              onClick={handleConnect}
              disabled={isConnecting}
              startIcon={isConnecting ? <CircularProgress size={20} /> : <AccountBalanceWalletIcon />}
              fullWidth
            >
              {isConnecting ? 'Connecting...' : 'Connect MetaMask'}
            </Button>
          </Box>
        ) : (
          <Box>
            <Box mb={2}>
              <Typography variant="body2" color="textSecondary">
                Connected Address
              </Typography>
              <Typography variant="body1" fontWeight="bold">
                {web3Service.getFormattedAddress()}
              </Typography>
            </Box>
            
            <Box mb={2}>
              <Typography variant="body2" color="textSecondary">
                ETH Balance
              </Typography>
              <Typography variant="h6" color="primary">
                {ethBalance} ETH
              </Typography>
            </Box>
            
            {!isOnSepolia && (
              <Alert severity="error" sx={{ mb: 2 }}>
                You're not on Sepolia network. Swaps won't work.
                <Button
                  variant="outlined"
                  color="error"
                  size="small"
                  onClick={handleSwitchNetwork}
                  sx={{ ml: 2 }}
                >
                  Switch to Sepolia
                </Button>
              </Alert>
            )}
            
            <Box display="flex" gap={2}>
              <Button
                variant="outlined"
                color="primary"
                startIcon={<SwapHorizIcon />}
                href={`https://sepolia.etherscan.io/address/${account}`}
                target="_blank"
                rel="noopener noreferrer"
                fullWidth
              >
                View on Etherscan
              </Button>
              
              <Button
                variant="outlined"
                color="error"
                startIcon={<LogoutIcon />}
                onClick={handleDisconnect}
                fullWidth
              >
                Disconnect
              </Button>
            </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
};

export default WalletConnect;