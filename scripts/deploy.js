async function main() {
  const [deployer] = await ethers.getSigners();
  
  console.log("Deploying contracts with account:", deployer.address);
  console.log("Account balance:", (await deployer.getBalance()).toString());
  
  // Deploy the swapper contract
  const UniswapMultihopSwapper = await ethers.getContractFactory("UniswapMultihopSwapper");
  const swapper = await UniswapMultihopSwapper.deploy();
  
  await swapper.deployed();
  
  console.log("UniswapMultihopSwapper deployed to:", swapper.address);
  
  // Save deployment info
  const fs = require("fs");
  const deployments = {
    swapper: swapper.address,
    network: network.name,
    timestamp: new Date().toISOString()
  };
  
  fs.writeFileSync(
    "deployment.json",
    JSON.stringify(deployments, null, 2)
  );
  
  console.log("Deployment info saved to deployment.json");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });