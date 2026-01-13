const { ethers } = require("hardhat");

async function main() {
  // Read the contract address from deployment.json
  const fs = require("fs");
  const deployments = JSON.parse(fs.readFileSync("deployment.json", "utf8"));
  const CONTRACT_ADDRESS = deployments.swapper;
  
  // Sepolia test tokens
  const WETH = "0x7b79995e5f793A07Bc00c21412e50Ecae098E7f9";
  const USDC = "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238";
  
  // Get signer
  const [signer] = await ethers.getSigners();
  console.log("Testing with account:", signer.address);
  
  // Get contract instance
  const Swapper = await ethers.getContractFactory("UniswapMultihopSwapper");
  const swapper = Swapper.attach(CONTRACT_ADDRESS);
  
  // Test 1: Check deployment
  console.log("\n1. Checking deployment...");
  console.log("Contract address:", swapper.address);
  console.log("WETH address from contract:", await swapper.WETH());
  
  // Test 2: Estimate a swap
  console.log("\n2. Estimating swap (WETH -> USDC)...");
  const amountIn = ethers.utils.parseEther("0.001"); // 0.001 ETH
  
  try {
    const estimate = await swapper.estimateV2Swap(WETH, USDC, amountIn);
    console.log("✅ Estimation successful!");
    console.log("Estimated USDC output:", ethers.utils.formatUnits(estimate, 6));
  } catch (error) {
    console.log("⚠️ Estimation failed (might need liquidity):", error.message);
  }
  
  // Test 3: Check if you have WETH
  console.log("\n3. Checking WETH balance...");
  const wethContract = new ethers.Contract(
    WETH,
    ["function balanceOf(address) view returns (uint256)"],
    signer
  );
  
  try {
    const wethBalance = await wethContract.balanceOf(signer.address);
    console.log("WETH Balance:", ethers.utils.formatEther(wethBalance), "WETH");
    
    if (wethBalance.eq(0)) {
      console.log("⚠️ You don't have WETH. Get some from:");
      console.log("   - Uniswap Sepolia: https://app.uniswap.org/");
      console.log("   - Swap ETH for WETH");
    }
  } catch (error) {
    console.log("Could not check WETH balance:", error.message);
  }
  
  console.log("\n🎉 Interaction test complete!");
  console.log("\n📋 Next steps:");
  console.log("1. Get WETH from Uniswap Sepolia");
  console.log("2. Approve the swapper contract to spend your WETH");
  console.log("3. Test swapWithV2() function");
  console.log("\nContract verified at:");
  console.log(`https://sepolia.etherscan.io/address/${CONTRACT_ADDRESS}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("❌ Error:", error.message);
    process.exit(1);
  });