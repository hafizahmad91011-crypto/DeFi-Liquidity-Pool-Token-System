async function main() {
  const fs = require("fs");
  const deployments = JSON.parse(fs.readFileSync("deployment.json", "utf8"));
  
  console.log("Verifying contract on Etherscan...");
  
  // Run hardhat verify command
  const { run } = require("hardhat");
  
  try {
    await run("verify:verify", {
      address: deployments.swapper,
      constructorArguments: [],
      contract: "contracts/UniswapMultihopSwapper.sol:UniswapMultihopSwapper"
    });
    
    console.log("Contract verified successfully!");
  } catch (error) {
    if (error.message.toLowerCase().includes("already verified")) {
      console.log("Contract already verified!");
    } else {
      console.error("Verification failed:", error);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });