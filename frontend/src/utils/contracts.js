import { ethers } from 'ethers';
import { web3Service } from './web3.js';

// Contract ABI - Generated from your contract
const CONTRACT_ABI = [
  "function swapWithV2(address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOutMin, uint256 deadline) external returns (uint256[] memory amounts)",
  "function swapWithV3(address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOutMin, uint256 deadline) external returns (uint256 amountOut)",
  "function estimateV2Swap(address tokenIn, address tokenOut, uint256 amountIn) external view returns (uint256 estimatedAmount)",
  "function getSwapPath(address tokenIn, address tokenOut) external view returns (address[] memory pathV2, bytes memory pathV3)",
  "function getPathThroughWETH(address tokenIn, address tokenOut) external view returns (address[] memory pathV2, bytes memory pathV3)",
  "function withdrawToken(address token, uint256 amount) external",
  "function withdrawETH(uint256 amount) external",
  "function WETH() external view returns (address)",
  "function USDC() external view returns (address)",
  "function DAI() external view returns (address)",
  "function UNISWAP_V2_ROUTER() external view returns (address)",
  "function UNISWAP_V3_ROUTER() external view returns (address)",
  "event SwapExecuted(address indexed user, address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut, uint8 version)"
];

// Sepolia token addresses (same as in your contract)
const TOKENS = {
  WETH: "0x7b79995e5f793A07Bc00c21412e50Ecae098E7f9",
  USDC: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
  DAI: "0xFF34B3d4Aee8ddCd6F9AFFFB6Fe49bD371b8a357"
};

class ContractService {
  constructor() {
    this.contract = null;
    this.contractAddress = import.meta.env.VITE_CONTRACT_ADDRESS;
    
    // Rate limiting and caching
    this.cache = new Map();
    this.cacheTimeout = 5000; // 5 seconds cache
    this.requestDelay = 1000; // 1000ms between requests
    this.lastRequestTime = 0;
  }

  // Rate limiting helper
  async waitForRateLimit() {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;
    
    if (timeSinceLastRequest < this.requestDelay) {
      const waitTime = this.requestDelay - timeSinceLastRequest;
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    this.lastRequestTime = Date.now();
  }
  
  // Cache helper
  getCacheKey(method, ...args) {
    return `${method}_${args.join('_')}`;
  }
  
  getCachedResult(key) {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return cached.value;
    }
    this.cache.delete(key);
    return null;
  }
  
  setCachedResult(key, value) {
    this.cache.set(key, {
      value,
      timestamp: Date.now()
    });
  }
  
  // Execute with rate limiting and retry
  async executeWithRetry(fn, retries = 3, backoff = 2500) {
    await this.waitForRateLimit();
    
    for (let i = 0; i < retries; i++) {
      try {
        const result = await fn();
        return result;
      } catch (error) {
        // Check for rate limiting
        if (error.code === -32005 || error.message.includes('rate limited') || error.message.includes('Request is being rate limited')) {
          if (i < retries - 1) {
            console.warn(`Rate limited, retrying in ${backoff}ms (attempt ${i + 1}/${retries})`);
            await new Promise(resolve => setTimeout(resolve, backoff));
            backoff *= 2; // Exponential backoff
            continue;
          }
        }
        throw error;
      }
    }
  }

  // Initialize contract instance
  async initContract() {
    try {
      if (!web3Service.signer) {
        console.log('Wallet not connected, skipping contract initialization');
        return false;
      }
      
      this.contract = new ethers.Contract(
        this.contractAddress,
        CONTRACT_ABI,
        web3Service.signer
      );
      
      return true;
    } catch (error) {
      console.error('Contract initialization failed:', error);
      return false;
    }
  }

  // Get contract constants
  async getContractInfo() {
    try {
      if (!web3Service.signer) {
        console.log('Wallet not connected, returning static contract info');
        return {
          weth: TOKENS.WETH,
          usdc: TOKENS.USDC,
          dai: TOKENS.DAI,
          v2Router: "0xC532a74256D3Db42D0Bf7a0400fEFDbad7694008",
          v3Router: "0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E",
          contractAddress: this.contractAddress
        };
      }
      
      // Check cache first
      const cacheKey = this.getCacheKey('contractInfo', web3Service.account);
      const cached = this.getCachedResult(cacheKey);
      if (cached) {
        return cached;
      }
      
      if (!this.contract) {
        const initialized = await this.initContract();
        if (!initialized) {
          throw new Error('Failed to initialize contract');
        }
      }
      
      // Use executeWithRetry for rate limiting
      const result = await this.executeWithRetry(async () => {
        const [weth, usdc, dai, v2Router, v3Router] = await Promise.all([
          this.contract.WETH(),
          this.contract.USDC(),
          this.contract.DAI(),
          this.contract.UNISWAP_V2_ROUTER(),
          this.contract.UNISWAP_V3_ROUTER()
        ]);
        
        return {
          weth,
          usdc,
          dai,
          v2Router,
          v3Router,
          contractAddress: this.contractAddress
        };
      });
      
      // Cache the result
      this.setCachedResult(cacheKey, result);
      return result;
      
    } catch (error) {
      console.error('Error getting contract info:', error);
      // Return static info as fallback
      return {
        weth: TOKENS.WETH,
        usdc: TOKENS.USDC,
        dai: TOKENS.DAI,
        v2Router: "0xC532a74256D3Db42D0Bf7a0400fEFDbad7694008",
        v3Router: "0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E",
        contractAddress: this.contractAddress
      };
    }
  }

  // Estimate swap
  async estimateSwap(tokenIn, tokenOut, amountIn, version = 'v2') {
    try {
      if (!this.contract) await this.initContract();
      
      // Check cache first
      const cacheKey = this.getCacheKey('estimate', tokenIn, tokenOut, amountIn, version);
      const cached = this.getCachedResult(cacheKey);
      if (cached !== null) {
        return cached;
      }
      
      const amountInWei = ethers.utils.parseEther(amountIn.toString());
      
      const result = await this.executeWithRetry(async () => {
        if (version === 'v2') {
          const estimatedAmount = await this.contract.estimateV2Swap(
            tokenIn,
            tokenOut,
            amountInWei
          );
          
          // USDC has 6 decimals, DAI has 18, WETH has 18
          const decimals = tokenOut === TOKENS.USDC ? 6 : 18;
          return ethers.utils.formatUnits(estimatedAmount, decimals);
        }
        
        return '0';
      });
      
      // Cache result (shorter cache for estimates)
      this.cacheTimeout = 3000; // 3 seconds for estimates
      this.setCachedResult(cacheKey, result);
      this.cacheTimeout = 3000; // Reset to default
      
      return result;
    } catch (error) {
      console.error('Estimation failed:', error);
      throw new Error(`Estimation failed: ${error.message}`);
    }
  }

  // Execute swap
  async executeSwap(tokenIn, tokenOut, amountIn, slippage = 0.5, version = 'v2', deadlineMinutes = 10) {
    try {
      if (!web3Service.signer) {
        throw new Error('Wallet not connected');
      }
      
      if (!this.contract) {
        const initialized = await this.initContract();
        if (!initialized) {
          throw new Error('Failed to initialize contract');
        }
      }
      
      // Pre-transaction validations
      console.log('Pre-transaction validations...');
      
      // Check if user has sufficient balance (account for gas costs)
      let userBalance;
      if (tokenIn === TOKENS.WETH) {
        // For WETH, check wrapped WETH balance (ERC20 token)
        userBalance = await this.getWrappedWETHBalance();
        const balanceNum = parseFloat(userBalance);
        
        // If insufficient wrapped WETH, check if user has native ETH to wrap
        if (balanceNum < amountIn) {
          const nativeETHBalance = await this.getTokenBalance(TOKENS.WETH, "WETH");
          const nativeETHNum = parseFloat(nativeETHBalance);
          
          if (nativeETHNum >= amountIn) {
            // User has enough native ETH, attempt to wrap it
            console.log("Insufficient wrapped WETH, attempting to wrap ETH...");
            try {
              await this.wrapETH(amountIn);
              console.log("ETH wrapping successful, checking balance again...");
              userBalance = await this.getWrappedWETHBalance();
            } catch (wrapError) {
              throw new Error(`Insufficient wrapped WETH balance. You have ${balanceNum.toFixed(6)} WETH but need ${amountIn} WETH. Please wrap your native ETH to WETH first. Error: ${wrapError.message}`);
            }
          } else {
            throw new Error(`Insufficient WETH balance. You have ${balanceNum.toFixed(6)} wrapped WETH and ${nativeETHNum.toFixed(6)} native ETH, but need ${amountIn} WETH for the swap.`);
          }
        }
      } else {
        userBalance = await this.getTokenBalance(tokenIn, this.getTokenSymbol(tokenIn));
      }
      const balanceNum = parseFloat(userBalance);
      
      // Reserve some ETH for gas costs if swapping WETH
      let gasReserve = 0;
      if (tokenIn === TOKENS.WETH) {
        // Dynamic gas reserve: 0.003 ETH for small swaps, 0.004 ETH for larger swaps
        gasReserve = amountIn < 0.01 ? 0.003 : 0.004;
      }
      
      // For WETH, also account for the actual swap amount plus gas
      const totalRequired = amountIn + gasReserve;
      
      if (balanceNum < totalRequired) {
        throw new Error(`Insufficient ${this.getTokenSymbol(tokenIn)} balance. You have ${balanceNum.toFixed(6)} but need ${totalRequired.toFixed(6)} (${amountIn} for swap + ${gasReserve} for gas).`); 
      }
      
      // Check if user has sufficient ETH for gas
      const ethBalance = await this.getTokenBalance(TOKENS.WETH, 'WETH');
      const ethNum = parseFloat(ethBalance);
      
      if (ethNum < 0.01) { // Minimum 0.01 ETH for gas
        throw new Error(`Insufficient ETH balance for gas fees. You have ${ethNum.toFixed(6)} ETH but need at least 0.01 ETH for gas.`);
      }
      
      // Check token approval
      const allowance = await this.checkAllowance(tokenIn);
      const allowanceNum = parseFloat(allowance);
      
      if (allowanceNum < amountIn) {
        console.log(`Insufficient allowance. Current: ${allowanceNum}, Required: ${amountIn}`);
        
        // For WETH, skip approval since it's native ETH
        if (tokenIn === TOKENS.WETH) {
          console.log('WETH detected, skipping approval (native ETH)');
        } else {
          // Try to approve automatically
          try {
            console.log('Attempting to approve token...');
            await this.approveToken(tokenIn, amountIn);
            console.log('Token approval successful');
          } catch (approveError) {
            // Handle user rejection specifically
            if (approveError.code === 'ACTION_REJECTED' || approveError.message.includes('User denied transaction signature')) {
              throw new Error(`Token approval was cancelled. Please approve ${this.getTokenSymbol(tokenIn)} manually in MetaMask and try again.`);
            }
            throw new Error(`Token approval failed. Please approve ${this.getTokenSymbol(tokenIn)} manually: ${approveError.message}`);
          }
        }
      }
      
      const amountInWei = ethers.utils.parseEther(amountIn.toString());
      
      // Get estimate first
      const estimatedOutput = await this.estimateSwap(tokenIn, tokenOut, amountIn, version);
      
      // Calculate minimum output with slippage
      const slippageFactor = (100 - slippage) / 100;
      const minAmountOut = parseFloat(estimatedOutput) * slippageFactor;
      
      // Determine decimals for output token
      const decimals = tokenOut === TOKENS.USDC ? 6 : 18;
      const minAmountOutWei = ethers.utils.parseUnits(minAmountOut.toFixed(decimals), decimals);
      
      // Calculate deadline (current time + minutes)
      const deadline = Math.floor(Date.now() / 1000) + (deadlineMinutes * 60);
      
      // Get current gas price from network
      const feeData = await web3Service.provider.getFeeData();
      
      // Estimate gas for transaction with better error handling
      let gasEstimate;
      let gasEstimationFailed = false;
      
      try {
        if (version === 'v2') {
          gasEstimate = await this.contract.estimateGas.swapWithV2(
            tokenIn,
            tokenOut,
            amountInWei,
            minAmountOutWei,
            deadline
          );
        } else {
          gasEstimate = await this.contract.estimateGas.swapWithV3(
            tokenIn,
            tokenOut,
            amountInWei,
            minAmountOutWei,
            deadline
          );
        }
      } catch (gasError) {
        console.warn('Gas estimation failed:', gasError.message);
        
        // Check for specific insufficient balance error
        if (gasError.message.includes('Insufficient token balance')) {
          // For WETH, provide more specific guidance about gas costs
          if (tokenIn === TOKENS.WETH) {
            // The contract might be checking balance differently, let us provide more detailed info
            console.log("WETH Balance Check - User has:", userBalance, "WETH, trying to swap:", amountIn, "WETH");
            throw new Error(`Contract rejected swap due to insufficient WETH balance. This might be a contract-side balance check. Current balance: ${userBalance} WETH, Trying to swap: ${amountIn} WETH. The contract may require additional WETH for liquidity or have different balance requirements.`);
          } else {
            throw new Error(`Insufficient ${this.getTokenSymbol(tokenIn)} balance for this swap. Current balance: ${userBalance} ${this.getTokenSymbol(tokenIn)}, Trying to swap: ${amountIn} ${this.getTokenSymbol(tokenIn)}. Please check your balance and try a smaller amount.`);
          }
        }
        
        gasEstimationFailed = true;
        
        // Use different gas limits based on transaction type
        if (version === 'v2') {
          gasEstimate = ethers.BigNumber.from('500000'); // Higher limit for V2 swaps
        } else {
          gasEstimate = ethers.BigNumber.from('400000'); // Slightly lower for V3
        }
      }
      
      // Add buffer - larger if estimation failed
      const bufferMultiplier = gasEstimationFailed ? 150 : 130; // 50% buffer if failed, 30% if succeeded
      const gasLimit = gasEstimate.mul(bufferMultiplier).div(100);
      
      // Cap gas limit to prevent excessive gas usage
      const maxGasLimit = ethers.BigNumber.from('800000');
      const finalGasLimit = gasLimit.gt(maxGasLimit) ? maxGasLimit : gasLimit;
      
      let tx;
      if (version === 'v2') {
        tx = await this.contract.swapWithV2(
          tokenIn,
          tokenOut,
          amountInWei,
          minAmountOutWei,
          deadline,
          {
            gasLimit: finalGasLimit,
            maxFeePerGas: feeData.maxFeePerGas || feeData.gasPrice,
            maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.utils.parseUnits('2', 'gwei'),
            type: 2 // EIP-1559 transaction
          }
        );
      } else {
        tx = await this.contract.swapWithV3(
          tokenIn,
          tokenOut,
          amountInWei,
          minAmountOutWei,
          deadline,
          {
            gasLimit: finalGasLimit,
            maxFeePerGas: feeData.maxFeePerGas || feeData.gasPrice,
            maxPriorityFeePerGas: feeData.maxPriorityFeePerGas || ethers.utils.parseUnits('2', 'gwei'),
            type: 2 // EIP-1559 transaction
          }
        );
      }
      
      // Wait for transaction confirmation
      const receipt = await tx.wait();
      
      return {
        success: true,
        transactionHash: tx.hash,
        receipt,
        estimatedOutput,
        minAmountOut
      };
    } catch (error) {
      console.error('Swap execution failed:', error);
      
      // Handle user rejection specifically
      if (error.code === 'ACTION_REJECTED' || error.message.includes('User denied transaction signature')) {
        throw new Error('Transaction was cancelled by user.');
      }
      
      // Handle transaction failure with receipt status
      if (error.receipt && error.receipt.status === 0) {
        // Check for common failure reasons
        if (error.receipt.gasUsed.eq(error.receipt.gasLimit)) {
          throw new Error('Transaction failed: Out of gas. Try increasing gas limit.');
        } else {
          throw new Error('Transaction failed on-chain. Possible reasons: insufficient liquidity, slippage too high, or insufficient token balance. Try adjusting slippage or check your balances.');
        }
      }
      
      // Handle CALL_EXCEPTION with more specific messages
      if (error.code === 'CALL_EXCEPTION') {
        if (error.transaction && error.transaction.data) {
          // Check if it's a swap function call
          if (error.transaction.data.startsWith('0xfde61faf') || error.transaction.data.startsWith('0xe3783004')) {
            throw new Error('Swap execution failed. This could be due to: insufficient liquidity, high slippage, or token approval issues. Please check your token balances and try with a higher slippage tolerance.');
          }
        }
        throw new Error('Contract execution failed. Please check your token approvals and balances.');
      }
      
      // Handle rate limiting specifically
      if (error.message.includes('rate limited') || error.code === -32005) {
        throw new Error('RPC rate limit exceeded. Please wait a moment and try again.');
      }
      
      // Provide more user-friendly error messages
      if (error.code === 'UNPREDICTABLE_GAS_LIMIT') {
        throw new Error('Transaction may fail. Please check your balance and token allowance.');
      } else if (error.code === -32603) {
        throw new Error('Transaction failed. The swap path may not exist or you have insufficient balance.');
      } else if (error.message.includes('execution reverted')) {
        throw new Error('Transaction was rejected. Please check token approval and balance.');
      } else if (error.message.includes('missing revert data')) {
        throw new Error('Transaction failed without specific reason. This might be due to insufficient liquidity or invalid swap path.');
      } else if (error.message.includes('insufficient funds')) {
        throw new Error('Insufficient ETH balance for gas fees.');
      } else {
        throw new Error(`Swap failed: ${error.message}`);
      }
    }
  }

  // Helper function to get token symbol from address
  getTokenSymbol(tokenAddress) {
    if (tokenAddress === TOKENS.WETH) return 'WETH';
    if (tokenAddress === TOKENS.USDC) return 'USDC';
    if (tokenAddress === TOKENS.DAI) return 'DAI';
    return 'Unknown';
  }

  // Get token balance
  async getTokenBalance(tokenAddress, tokenSymbol) {
    try {
      if (!web3Service.account) return '0';
      
      // Check cache first
      const cacheKey = this.getCacheKey('balance', tokenAddress, web3Service.account);
      const cached = this.getCachedResult(cacheKey);
      if (cached !== null) {
        return cached;
      }
      
      let result;
      
      // Special handling for WETH (native ETH balance)
      if (tokenAddress === TOKENS.WETH) {
        result = await this.executeWithRetry(async () => {
          const balance = await web3Service.provider.getBalance(web3Service.account);
          return ethers.utils.formatEther(balance);
        });
      } else {
        // ERC20 ABI for balanceOf
        const erc20Abi = ['function balanceOf(address) view returns (uint256)'];
        const tokenContract = new ethers.Contract(
          tokenAddress,
          erc20Abi,
          web3Service.provider
        );
        
        result = await this.executeWithRetry(async () => {
          const balance = await tokenContract.balanceOf(web3Service.account);
          
          // Determine decimals based on token symbol
          const decimals = tokenSymbol === 'USDC' ? 6 : 18;
          return ethers.utils.formatUnits(balance, decimals);
        });
      }
      
      // Cache result
      this.setCachedResult(cacheKey, result);
      return result;
    } catch (error) {
      console.error(`Error getting ${tokenSymbol} balance:`, error);
      return '0';
    }
  }

  // Wrap ETH to WETH
  async wrapETH(amount) {
    try {
      if (!web3Service.signer) throw new Error('Wallet not connected');
      
      // WETH contract ABI for deposit
      const wethAbi = [
        'function deposit() external payable'
      ];
      
      const wethContract = new ethers.Contract(
        TOKENS.WETH,
        wethAbi,
        web3Service.signer
      );
      
      const amountWei = ethers.utils.parseEther(amount.toString());
      
      const tx = await wethContract.deposit({
        value: amountWei
      });
      
      const receipt = await tx.wait();
      
      return {
        success: true,
        transactionHash: tx.hash,
        receipt
      };
    } catch (error) {
      console.error('ETH wrapping failed:', error);
      throw error;
    }
  }
  
  // Check if user has wrapped WETH balance
  async getWrappedWETHBalance() {
    try {
      if (!web3Service.account) return '0';
      
      const erc20Abi = ['function balanceOf(address) view returns (uint256)'];
      const wethContract = new ethers.Contract(
        TOKENS.WETH,
        erc20Abi,
        web3Service.provider
      );
      
      const balance = await wethContract.balanceOf(web3Service.account);
      return ethers.utils.formatEther(balance);
    } catch (error) {
      console.error('Error getting wrapped WETH balance:', error);
      return '0';
    }
  }

  // Approve token spending
  async approveToken(tokenAddress, amount) {
    try {
      if (!web3Service.signer) throw new Error('Wallet not connected');
      
      const erc20Abi = [
        'function approve(address spender, uint256 amount) external returns (bool)'
      ];
      
      const tokenContract = new ethers.Contract(
        tokenAddress,
        erc20Abi,
        web3Service.signer
      );
      
      const amountWei = ethers.utils.parseEther(amount.toString());
      
      const tx = await tokenContract.approve(this.contractAddress, amountWei);
      const receipt = await tx.wait();
      
      return {
        success: true,
        transactionHash: tx.hash,
        receipt
      };
    } catch (error) {
      console.error('Token approval failed:', error);
      throw error;
    }
  }

  // Check token allowance
  async checkAllowance(tokenAddress) {
    try {
      if (!web3Service.account) return '0';
      
      // Check cache first
      const cacheKey = this.getCacheKey('allowance', tokenAddress, web3Service.account, this.contractAddress);
      const cached = this.getCachedResult(cacheKey);
      if (cached !== null) {
        return cached;
      }
      
      // ERC20 ABI for allowance
      const erc20Abi = ['function allowance(address owner, address spender) view returns (uint256)'];
      const tokenContract = new ethers.Contract(
        tokenAddress,
        erc20Abi,
        web3Service.provider
      );
      
      const result = await this.executeWithRetry(async () => {
        const allowance = await tokenContract.allowance(web3Service.account, this.contractAddress);
        return ethers.utils.formatEther(allowance);
      });
      
      // Cache result
      this.setCachedResult(cacheKey, result);
      return result;
    } catch (error) {
      console.error('Error checking allowance:', error);
      return '0';
    }
  }
}

export const contractService = new ContractService();
export { TOKENS };
