import detectEthereumProvider from '@metamask/detect-provider';
import { ethers } from 'ethers';

class Web3Service {
  constructor() {
    this.provider = null;
    this.signer = null;
    this.account = null;
    this.chainId = null;
  }

  // Check if MetaMask is installed
  async checkMetaMask() {
    try {
      // Check if window.ethereum exists first
      if (typeof window.ethereum === 'undefined') {
        console.log('MetaMask not detected');
        return false;
      }
      
      this.provider = await detectEthereumProvider();
      
      if (!this.provider) {
        console.log('Ethereum provider not detected');
        return false;
      }
      
      return true;
    } catch (error) {
      console.error('MetaMask detection failed:', error);
      return false;
    }
  }

  // Connect to MetaMask
  async connectWallet() {
    try {
      // Request account access
      const accounts = await window.ethereum.request({
        method: 'eth_requestAccounts'
      });
      
      this.account = accounts[0];
      
      // Get network/chain ID
      this.chainId = await window.ethereum.request({
        method: 'eth_chainId'
      });
      
      // Create ethers provider and signer with better configuration
      const web3Provider = new ethers.providers.Web3Provider(window.ethereum, {
        name: 'sepolia',
        chainId: 11155111
      });
      this.signer = web3Provider.getSigner();
      this.provider = web3Provider;
      
      // Listen for account changes
      window.ethereum.on('accountsChanged', (accounts) => {
        this.account = accounts[0] || null;
        window.location.reload();
      });
      
      // Listen for chain changes
      window.ethereum.on('chainChanged', (chainId) => {
        this.chainId = chainId;
        window.location.reload();
      });
      
      return {
        success: true,
        account: this.account,
        chainId: this.chainId
      };
    } catch (error) {
      console.error('Connection failed:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  // Check if connected to Sepolia
  isSepoliaNetwork() {
    // Sepolia chain ID: 11155111 (decimal) or 0xaa36a7 (hex)
    return this.chainId === '0xaa36a7' || parseInt(this.chainId) === 11155111;
  }

  // Switch to Sepolia network
  async switchToSepolia() {
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: '0xaa36a7' }] // Sepolia chain ID
      });
      return true;
    } catch (error) {
      // If network not added, add it
      if (error.code === 4902) {
        return this.addSepoliaNetwork();
      }
      return false;
    }
  }

  // Add Sepolia network to MetaMask
  async addSepoliaNetwork() {
    try {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [{
          chainId: '0xaa36a7',
          chainName: 'Sepolia Test Network',
          nativeCurrency: {
            name: 'Sepolia ETH',
            symbol: 'ETH',
            decimals: 18
          },
          rpcUrls: [import.meta.env.VITE_SEPOLIA_RPC],
          blockExplorerUrls: ['https://sepolia.etherscan.io/']
        }]
      });
      return true;
    } catch (error) {
      console.error('Failed to add network:', error);
      return false;
    }
  }

  // Get ETH balance
  async getEthBalance() {
    try {
      if (!this.account) return '0';
      const balance = await this.provider.getBalance(this.account);
      return ethers.utils.formatEther(balance);
    } catch (error) {
      console.error('Error getting balance:', error);
      return '0';
    }
  }

  // Get formatted address
  getFormattedAddress() {
    if (!this.account) return '';
    return `${this.account.slice(0, 6)}...${this.account.slice(-4)}`;
  }

  // Disconnect wallet
  disconnect() {
    this.provider = null;
    this.signer = null;
    this.account = null;
    this.chainId = null;
  }
}

export const web3Service = new Web3Service();