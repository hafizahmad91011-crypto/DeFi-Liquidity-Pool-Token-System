import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  TextField,
  Typography,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Slider,
  Alert,
  CircularProgress,
  Divider,
  Chip,
  IconButton,
  Tooltip
} from '@mui/material';
import SwapVertIcon from '@mui/icons-material/SwapVert';
import CalculateIcon from '@mui/icons-material/Calculate';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningIcon from '@mui/icons-material/Warning';
import InfoIcon from '@mui/icons-material/Info';
import RefreshIcon from '@mui/icons-material/Refresh';
import { contractService, TOKENS } from '../utils/contracts.js';
import { web3Service } from '../utils/web3.js';
import toast from 'react-hot-toast';

const TokenSwap = () => {
  // State variables
  const [fromToken, setFromToken] = useState('WETH');
  const [toToken, setToToken] = useState('USDC');
  const [amount, setAmount] = useState('');
  const [slippage, setSlippage] = useState(0.5);
  const [deadline, setDeadline] = useState(10);
  const [version, setVersion] = useState('v2');
  const [estimatedOutput, setEstimatedOutput] = useState('');
  const [isEstimating, setIsEstimating] = useState(false);
  const [isSwapping, setIsSwapping] = useState(false);
  const [balances, setBalances] = useState({});
  const [allowances, setAllowances] = useState({});
  const [needsApproval, setNeedsApproval] = useState(false);
  const [contractInfo, setContractInfo] = useState(null);

  // Token options
  const tokenOptions = [
    { symbol: 'WETH', address: TOKENS.WETH, name: 'Wrapped Ether' },
    { symbol: 'USDC', address: TOKENS.USDC, name: 'USD Coin' },
    { symbol: 'DAI', address: TOKENS.DAI, name: 'DAI Stablecoin' }
  ];

  useEffect(() => {
    loadContractInfo();
    if (web3Service.account) {
      loadBalances();
      checkAllowances();
    }
  }, [web3Service.account]);

  useEffect(() => {
    if (amount && fromToken && toToken && !isEstimating) {
      debouncedEstimate();
    }
  }, [amount, fromToken, toToken, version]);

  const loadContractInfo = async () => {
    try {
      const info = await contractService.getContractInfo();
      setContractInfo(info);
    } catch (error) {
      console.error('Failed to load contract info:', error);
    }
  };

  const loadBalances = async () => {
    try {
      if (!web3Service.account) {
        console.log('No wallet connected, skipping balance loading');
        return;
      }
      
      const balancePromises = tokenOptions.map(async (token) => {
        const balance = await contractService.getTokenBalance(token.address, token.symbol);
        return { [token.symbol]: balance };
      });

      const balanceResults = await Promise.all(balancePromises);
      const newBalances = Object.assign({}, ...balanceResults);
      setBalances(newBalances);
    } catch (error) {
      toast.error('Failed to load balances');
    }
  };

  const checkAllowances = async () => {
    try {
      if (!web3Service.account) {
        console.log('No wallet connected, skipping allowance check');
        return;
      }
      
      const allowancePromises = tokenOptions.map(async (token) => {
        const allowance = await contractService.checkAllowance(token.address);
        return { [token.symbol]: parseFloat(allowance) };
      });

      const allowanceResults = await Promise.all(allowancePromises);
      const newAllowances = Object.assign({}, ...allowanceResults);
      setAllowances(newAllowances);
      
      // Check if current fromToken needs approval
      const currentAllowance = newAllowances[fromToken] || 0;
      const needs = parseFloat(amount) > currentAllowance;
      setNeedsApproval(needs);
    } catch (error) {
      console.error('Error checking allowances:', error);
    }
  };

  const debouncedEstimate = (() => {
    let timeout;
    return () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        estimateSwap();
      }, 500);
    };
  })();

  const estimateSwap = async () => {
    if (!amount || parseFloat(amount) <= 0) {
      setEstimatedOutput('');
      return;
    }

    setIsEstimating(true);
    try {
      const fromAddress = tokenOptions.find(t => t.symbol === fromToken)?.address;
      const toAddress = tokenOptions.find(t => t.symbol === toToken)?.address;

      const output = await contractService.estimateSwap(
        fromAddress,
        toAddress,
        amount,
        version
      );

      setEstimatedOutput(output);
    } catch (error) {
      toast.error(`Estimation failed: ${error.message}`);
      setEstimatedOutput('');
    } finally {
      setIsEstimating(false);
    }
  };

  const handleApprove = async () => {
    try {
      const token = tokenOptions.find(t => t.symbol === fromToken);
      toast.loading('Approving token...');
      
      await contractService.approveToken(token.address, amount);
      
      toast.dismiss();
      toast.success('Token approved successfully!');
      
      // Update allowances
      await checkAllowances();
    } catch (error) {
      toast.dismiss();
      toast.error(`Approval failed: ${error.message}`);
    }
  };

  const handleSwap = async () => {
    if (!web3Service.account) {
      toast.error('Please connect your wallet first');
      return;
    }

    if (!web3Service.isSepoliaNetwork()) {
      toast.error('Please switch to Sepolia network');
      return;
    }

    if (needsApproval) {
      toast.error('Please approve token spending first');
      return;
    }

    setIsSwapping(true);
    try {
      const fromAddress = tokenOptions.find(t => t.symbol === fromToken)?.address;
      const toAddress = tokenOptions.find(t => t.symbol === toToken)?.address;

      toast.loading('Processing swap...');

      const result = await contractService.executeSwap(
        fromAddress,
        toAddress,
        amount,
        slippage,
        version,
        deadline
      );

      toast.dismiss();
      toast.success(
        <Box>
          Swap successful!
          <br />
          <a 
            href={`https://sepolia.etherscan.io/tx/${result.transactionHash}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'white', textDecoration: 'underline' }}
          >
            View transaction
          </a>
        </Box>,
        { duration: 5000 }
      );

      // Refresh balances
      await loadBalances();
      
      // Reset form
      setAmount('');
      setEstimatedOutput('');
      
    } catch (error) {
      toast.dismiss();
      toast.error(`Swap failed: ${error.message}`);
    } finally {
      setIsSwapping(false);
    }
  };

  const handleSwitchTokens = () => {
    setFromToken(toToken);
    setToToken(fromToken);
    setEstimatedOutput('');
  };

  const getTokenBalance = (symbol) => {
    return balances[symbol] ? parseFloat(balances[symbol]).toFixed(4) : '0.0000';
  };

  const formatOutput = (output) => {
    if (!output) return '0.00';
    const num = parseFloat(output);
    return num.toFixed(num < 1 ? 6 : 2);
  };

  const isValidSwap = () => {
    return (
      web3Service.account &&
      web3Service.isSepoliaNetwork() &&
      amount &&
      parseFloat(amount) > 0 &&
      fromToken !== toToken &&
      !needsApproval &&
      !isEstimating &&
      estimatedOutput
    );
  };

  return (
    <Card>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
          <Typography variant="h5" component="h1" fontWeight="bold">
            Token Swapper
          </Typography>
          
          <Box display="flex" gap={1}>
            <Chip
              label="Uniswap V2"
              color={version === 'v2' ? "primary" : "default"}
              onClick={() => setVersion('v2')}
              clickable
            />
            <Chip
              label="Uniswap V3"
              color={version === 'v3' ? "primary" : "default"}
              onClick={() => setVersion('v3')}
              clickable
            />
          </Box>
        </Box>

        {/* Contract Info */}
        {contractInfo && (
          <Alert 
            severity="info" 
            icon={<InfoIcon />}
            sx={{ mb: 3 }}
          >
            Contract: {contractInfo.contractAddress.slice(0, 10)}...{contractInfo.contractAddress.slice(-8)}
          </Alert>
        )}

        {/* From Token Section */}
        <Box mb={3}>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
            <Typography variant="body2" color="textSecondary">
              From
            </Typography>
            <Typography variant="caption" color="textSecondary">
              Balance: {getTokenBalance(fromToken)} {fromToken}
            </Typography>
          </Box>
          
          <Box display="flex" gap={2} alignItems="center">
            <FormControl sx={{ minWidth: 120 }}>
              <InputLabel>Token</InputLabel>
              <Select
                value={fromToken}
                label="Token"
                onChange={(e) => setFromToken(e.target.value)}
              >
                {tokenOptions.map((token) => (
                  <MenuItem key={token.symbol} value={token.symbol}>
                    {token.symbol}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            
            <TextField
              fullWidth
              type="number"
              label="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.0"
              InputProps={{
                endAdornment: (
                  <Button 
                    size="small" 
                    onClick={() => setAmount(balances[fromToken] || '0')}
                  >
                    MAX
                  </Button>
                )
              }}
            />
          </Box>
        </Box>

        {/* Switch Button */}
        <Box display="flex" justifyContent="center" my={2}>
          <IconButton
            onClick={handleSwitchTokens}
            sx={{
              border: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper'
            }}
          >
            <SwapVertIcon />
          </IconButton>
        </Box>

        {/* To Token Section */}
        <Box mb={3}>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
            <Typography variant="body2" color="textSecondary">
              To
            </Typography>
            <Typography variant="caption" color="textSecondary">
              Balance: {getTokenBalance(toToken)} {toToken}
            </Typography>
          </Box>
          
          <Box display="flex" gap={2} alignItems="center">
            <FormControl sx={{ minWidth: 120 }}>
              <InputLabel>Token</InputLabel>
              <Select
                value={toToken}
                label="Token"
                onChange={(e) => setToToken(e.target.value)}
              >
                {tokenOptions.map((token) => (
                  <MenuItem key={token.symbol} value={token.symbol}>
                    {token.symbol}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            
            <TextField
              fullWidth
              type="text"
              label="Estimated Output"
              value={isEstimating ? 'Calculating...' : formatOutput(estimatedOutput)}
              disabled
              InputProps={{
                endAdornment: isEstimating ? (
                  <CircularProgress size={20} />
                ) : (
                  <Tooltip title="Refresh estimate">
                    <IconButton size="small" onClick={estimateSwap}>
                      <RefreshIcon />
                    </IconButton>
                  </Tooltip>
                )
              }}
            />
          </Box>
        </Box>

        <Divider sx={{ my: 3 }} />

        {/* Settings Section */}
        <Box mb={3}>
          <Typography variant="subtitle2" gutterBottom>
            Swap Settings
          </Typography>
          
          <Box mb={2}>
            <Typography variant="body2" color="textSecondary" gutterBottom>
              Slippage Tolerance: {slippage}%
            </Typography>
            <Slider
              value={slippage}
              onChange={(_, value) => setSlippage(value)}
              min={0.1}
              max={5}
              step={0.1}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${value}%`}
            />
          </Box>
          
          <Box>
            <Typography variant="body2" color="textSecondary" gutterBottom>
              Transaction Deadline: {deadline} minutes
            </Typography>
            <Slider
              value={deadline}
              onChange={(_, value) => setDeadline(value)}
              min={1}
              max={30}
              step={1}
              valueLabelDisplay="auto"
              valueLabelFormat={(value) => `${value}m`}
            />
          </Box>
        </Box>

        {/* Approval & Swap Buttons */}
        {needsApproval ? (
          <Alert severity="warning" sx={{ mb: 2 }}>
            You need to approve {fromToken} spending before swapping
          </Alert>
        ) : null}

        <Box display="flex" gap={2}>
          {needsApproval && (
            <Button
              variant="contained"
              color="warning"
              onClick={handleApprove}
              disabled={!amount || parseFloat(amount) <= 0}
              fullWidth
              startIcon={<CheckCircleIcon />}
            >
              Approve {fromToken}
            </Button>
          )}
          
          <Button
            variant="contained"
            color="primary"
            onClick={handleSwap}
            disabled={!isValidSwap() || isSwapping}
            fullWidth
            startIcon={isSwapping ? <CircularProgress size={20} /> : <CalculateIcon />}
            size="large"
          >
            {isSwapping ? 'Swapping...' : `Swap via ${version.toUpperCase()}`}
          </Button>
        </Box>

        {/* Info Panel */}
        <Box mt={3} p={2} bgcolor="background.default" borderRadius={1}>
          <Typography variant="caption" color="textSecondary">
            <WarningIcon fontSize="small" sx={{ mr: 0.5, verticalAlign: 'middle' }} />
            Ensure you have sufficient {fromToken} balance and Sepolia ETH for gas fees.
            Slippage protects against price movements during swap execution.
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
};

export default TokenSwap;