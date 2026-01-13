const { ethers } = require("hardhat");

async function main() {
  console.log("Testing swap functionality...");
  
  // Get the deployed contract
  const contractAddress = "0xFF453C82f52651de131afA0F7184e8de4eF06842";
  const swapper = await ethers.getContractAt("UniswapMultihopSwapper", contractAddress);
  
  // Test addresses
  const WETH = "0x7b79995e5f793A07Bc00c21412e50Ecae098E7f9";
  const USDC = "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238";
  const USER = "0x37239a1fC2a78d7aB497FdE4E95E3896D154a0b9";
  
  // Check user balance
  try {
    const userBalance = await swapper.getUserBalance(WETH, USER);
    console.log("User WETH balance:", ethers.utils.formatEther(userBalance));
    
    // Test path generation
    const [pathV2, pathV3] = await swapper.getSwapPath(WETH, USDC);
    console.log("V2 Path:", pathV2);
    console.log("V3 Path:", pathV3);
    
    // Test estimation
    const estimated = await swapper.estimateV2Swap(WETH, USDC, ethers.utils.parseEther("0.01"));
    console.log("Estimated output:", estimated.toString());
    
  } catch (error) {
    console.error("Test failed:", error);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
