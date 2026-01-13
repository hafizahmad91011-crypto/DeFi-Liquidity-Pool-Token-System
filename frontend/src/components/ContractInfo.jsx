import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider,
  IconButton,
  Chip,
  Tooltip,
  Alert
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import LinkIcon from '@mui/icons-material/Link';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import { contractService } from '../utils/contracts.js';
import toast from 'react-hot-toast';

const ContractInfo = () => {
  const [contractInfo, setContractInfo] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadContractInfo();
  }, []);

  const loadContractInfo = async () => {
    try {
      const info = await contractService.getContractInfo();
      setContractInfo(info);
    } catch (error) {
      console.error('Failed to load contract info:', error);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 10)}...${address.slice(-8)}`;
  };

  if (!contractInfo) {
    return (
      <Card>
        <CardContent>
          <Typography>Loading contract information...</Typography>
        </CardContent>
      </Card>
    );
  }

  const items = [
    {
      icon: <AccountBalanceWalletIcon />,
      label: 'Contract Address',
      value: contractInfo.contractAddress,
      link: `https://sepolia.etherscan.io/address/${contractInfo.contractAddress}`
    },
    {
      icon: <SwapHorizIcon />,
      label: 'Uniswap V2 Router',
      value: contractInfo.v2Router,
      link: `https://sepolia.etherscan.io/address/${contractInfo.v2Router}`
    },
    {
      icon: <SwapHorizIcon />,
      label: 'Uniswap V3 Router',
      value: contractInfo.v3Router,
      link: `https://sepolia.etherscan.io/address/${contractInfo.v3Router}`
    },
    {
      icon: 'WETH',
      label: 'WETH Token',
      value: contractInfo.weth,
      link: `https://sepolia.etherscan.io/address/${contractInfo.weth}`
    },
    {
      icon: 'USDC',
      label: 'USDC Token',
      value: contractInfo.usdc,
      link: `https://sepolia.etherscan.io/address/${contractInfo.usdc}`
    },
    {
      icon: 'DAI',
      label: 'DAI Token',
      value: contractInfo.dai,
      link: `https://sepolia.etherscan.io/address/${contractInfo.dai}`
    }
  ];

  return (
    <Card>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h6" component="h3">
            Contract Information
          </Typography>
          <Chip label="Sepolia Testnet" color="primary" size="small" />
        </Box>

        <Alert severity="info" sx={{ mb: 3 }}>
          This dApp interacts with your deployed Uniswap Multihop Swapper contract.
          All addresses are for Sepolia test network.
        </Alert>

        <List>
          {items.map((item, index) => (
            <React.Fragment key={item.label}>
              <ListItem
                secondaryAction={
                  <Box display="flex" gap={1}>
                    <Tooltip title="Copy address">
                      <IconButton
                        edge="end"
                        size="small"
                        onClick={() => copyToClipboard(item.value)}
                      >
                        {copied ? <CheckIcon fontSize="small" /> : <ContentCopyIcon fontSize="small" />}
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="View on Etherscan">
                      <IconButton
                        edge="end"
                        size="small"
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <LinkIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                }
              >
                <ListItemIcon>
                  {typeof item.icon === 'string' ? (
                    <Chip label={item.icon} size="small" />
                  ) : (
                    item.icon
                  )}
                </ListItemIcon>
                <ListItemText
                  primary={item.label}
                  secondary={formatAddress(item.value)}
                />
              </ListItem>
              {index < items.length - 1 && <Divider variant="inset" component="li" />}
            </React.Fragment>
          ))}
        </List>

        <Box mt={3}>
          <Typography variant="caption" color="textSecondary">
            Contract: {contractInfo.contractAddress}
            <br />
            Network: Sepolia (Chain ID: 11155111)
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
};

export default ContractInfo;