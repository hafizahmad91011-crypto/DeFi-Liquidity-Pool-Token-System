// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;
 
// how ERC20 tokens behave
//how Uniswap V2 works
//how Uniswap V3 works

import "./interfaces/IERC20.sol";
import "./interfaces/IUniswapV2Router.sol";  
import "./interfaces/IUniswapV3Router.sol";

contract UniswapMultihopSwapper {
    //These addresses tell the contract where the Uniswap V2 and V3 routers are on Sepolia so token swaps can work correctly and safely.
    //Used to send swap requests to the correct Uniswap router
    //Without the address, the contract cannot talk to Uniswap
    // Uniswap V2 Router addresses (Sepolia)
    address public constant UNISWAP_V2_ROUTER = 0xC532a74256D3Db42D0Bf7a0400fEFDbad7694008;
    
    // Uniswap V3 Router addresses (Sepolia)
    address public constant UNISWAP_V3_ROUTER = 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E;
    
    // Common tokens on Sepolia for path finding
    address public constant WETH = 0x7b79995e5f793A07Bc00c21412e50Ecae098E7f9;
    address public constant USDC = 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238;
    address public constant DAI = 0xFF34B3d4Aee8ddCd6F9AFFFB6Fe49bD371b8a357;
    
    // Events
    //Events log swap details efficiently on the blockchain, letting frontends track transactions and filter them by user.
    event SwapExecuted(
        address indexed user,
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 amountOut,
        uint8 version
    );
    
    event DebugInfo(
        address indexed user,
        string message,
        uint256 value
    );
    
    enum SwapVersion { V2, V3 }
    
    constructor() {}
    
    /**
     * @notice Get suggested path for token swap
     * @dev Simple path finding - tries direct path first, then through common tokens
     * In production, you'd want a more sophisticated algorithm or off-chain computation
     */
     //This function takes two token addresses and returns:
            //a normal token path for Uniswap V2
            //an encoded path for Uniswap V3
     //🧠 V2 uses arrays because swaps are simple.
     //🧠 V3 uses bytes because swaps need token + fee info and must be gas-efficient.
    function getSwapPath(
        address tokenIn,
        address tokenOut
    ) public pure returns (address[] memory pathV2, bytes memory pathV3) {
        // For V2: Return array of addresses
        // Try direct path first
        address[] memory directPath = new address[](2);
        directPath[0] = tokenIn;
        directPath[1] = tokenOut;
        
        // For V3: Return encoded bytes path
        // Format: tokenIn + fee + tokenOut
        // Using 0.3% fee (3000) as default
        pathV3 = abi.encodePacked(tokenIn, uint24(3000), tokenOut);
        
        return (directPath, pathV3);
    }
    
    /**
     * @notice Get alternative path through WETH if direct path doesn't exist
     */
    function getPathThroughWETH(
        address tokenIn,
        address tokenOut
    ) public pure returns (address[] memory pathV2, bytes memory pathV3) {
        address[] memory wethPath = new address[](3);
        wethPath[0] = tokenIn;
        wethPath[1] = WETH;
        wethPath[2] = tokenOut;
        
        // For V3: tokenIn + fee + WETH + fee + tokenOut
        pathV3 = abi.encodePacked(
            tokenIn, uint24(3000), WETH, uint24(3000), tokenOut
        );
        
        return (wethPath, pathV3);
    }
    
    /**
     * @notice Execute swap using Uniswap V2
     */
    function swapWithV2(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 amountOutMin,
        uint256 deadline
    ) external returns (uint256[] memory amounts) {
        require(amountIn > 0, "Amount must be greater than 0");
        require(deadline > block.timestamp, "Deadline has passed");
        
        // Emit debug info
        emit DebugInfo(msg.sender, "Swap started", amountIn);
        
        // Check if user has sufficient balance
        uint256 userBalance = IERC20(tokenIn).balanceOf(msg.sender);
        emit DebugInfo(msg.sender, "User balance", userBalance);
        require(userBalance >= amountIn, "Insufficient token balance");
        
        // Transfer tokens from user to contract
        IERC20(tokenIn).transferFrom(msg.sender, address(this), amountIn);
        
        // Check contract's token balance
        uint256 contractBalance = IERC20(tokenIn).balanceOf(address(this));
        emit DebugInfo(msg.sender, "Contract balance", contractBalance);
        require(contractBalance >= amountIn, "Contract did not receive tokens");
        
        // Approve router to spend tokens
        IERC20(tokenIn).approve(UNISWAP_V2_ROUTER, amountIn);
        
        // Get path
        (address[] memory path, ) = getSwapPath(tokenIn, tokenOut);
        emit DebugInfo(msg.sender, "Path length", path.length);
        
        // Try direct swap first
        try IUniswapV2Router(UNISWAP_V2_ROUTER).swapExactTokensForTokens(
            amountIn,
            amountOutMin,
            path,
            msg.sender,
            deadline
        ) returns (uint256[] memory swapAmounts) {
            emit SwapExecuted(
                msg.sender,
                tokenIn,
                tokenOut,
                amountIn,
                swapAmounts[swapAmounts.length - 1],
                2
            );
            return swapAmounts;
        } catch {
            emit DebugInfo(msg.sender, "Direct swap failed, trying WETH path", 0);
            
            // If direct swap fails, try through WETH
            (address[] memory wethPath, ) = getPathThroughWETH(tokenIn, tokenOut);
            emit DebugInfo(msg.sender, "WETH path length", wethPath.length);
            
            uint256[] memory swapAmounts = IUniswapV2Router(UNISWAP_V2_ROUTER).swapExactTokensForTokens(
                amountIn,
                amountOutMin,
                wethPath,
                msg.sender,
                deadline
            );
            
            emit SwapExecuted(
                msg.sender,
                tokenIn,
                tokenOut,
                amountIn,
                swapAmounts[swapAmounts.length - 1],
                2
            );
            return swapAmounts;
        }
    }
    
    /**
     * @notice Execute swap using Uniswap V3
     */
    function swapWithV3(
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 amountOutMin,
        uint256 deadline
    ) external returns (uint256 amountOut) {
        require(amountIn > 0, "Amount must be greater than 0");
        require(deadline > block.timestamp, "Deadline has passed");
        
        // Check if user has sufficient balance
        require(IERC20(tokenIn).balanceOf(msg.sender) >= amountIn, "Insufficient token balance");
        
        // Transfer tokens from user to contract
        IERC20(tokenIn).transferFrom(msg.sender, address(this), amountIn);
        
        // Check contract's token balance
        require(IERC20(tokenIn).balanceOf(address(this)) >= amountIn, "Contract did not receive tokens");
        
        // Approve router to spend tokens
        IERC20(tokenIn).approve(UNISWAP_V3_ROUTER, amountIn);
        
        // Get path
        (, bytes memory path) = getSwapPath(tokenIn, tokenOut);
        
        // Prepare swap params
        IUniswapV3Router.ExactInputParams memory params = IUniswapV3Router.ExactInputParams({
            path: path,
            recipient: msg.sender,
            deadline: deadline,
            amountIn: amountIn,
            amountOutMinimum: amountOutMin
        });
        
        // Execute swap
        amountOut = IUniswapV3Router(UNISWAP_V3_ROUTER).exactInput(params);
        
        emit SwapExecuted(
            msg.sender,
            tokenIn,
            tokenOut,
            amountIn,
            amountOut,
            3
        );
    }
    
    /**
     * @notice Get estimated output amount for V2 swap
     */
    function estimateV2Swap(
        address tokenIn,
        address tokenOut,
        uint256 amountIn
    ) external view returns (uint256 estimatedAmount) {
        // FIXED: Properly destructure the tuple
        (address[] memory directPath, ) = getSwapPath(tokenIn, tokenOut);
        
        try IUniswapV2Router(UNISWAP_V2_ROUTER).getAmountsOut(
            amountIn,
            directPath
        ) returns (uint256[] memory amounts) {
            return amounts[amounts.length - 1];
        } catch {
            // Try through WETH
            (address[] memory wethPath, ) = getPathThroughWETH(tokenIn, tokenOut);
            uint256[] memory amounts = IUniswapV2Router(UNISWAP_V2_ROUTER).getAmountsOut(
                amountIn,
                wethPath
            );
            return amounts[amounts.length - 1];
        }
    }
    
    /**
     * @notice Emergency withdraw tokens (owner function)
     */

     //Allows withdrawal of ERC20 tokens from the smart contract to the caller’s address.
    function withdrawToken(address token, uint256 amount) external {
        IERC20(token).transfer(msg.sender, amount);
    }
    
    /**
     * @notice Emergency withdraw ETH
     */
     //payable allows a function or address to receive or send Ether safely in Solidity.
    function withdrawETH(uint256 amount) external {
        payable(msg.sender).transfer(amount);
    }
    
    // Receive ETH
    receive() external payable {}
}