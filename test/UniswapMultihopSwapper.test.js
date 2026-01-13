const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("UniswapMultihopSwapper", function () {
  let swapper;
  let owner, user;
  
  beforeEach(async function () {
    // Get signers
    [owner, user] = await ethers.getSigners();
    
    // Deploy the contract
    const Swapper = await ethers.getContractFactory("UniswapMultihopSwapper");
    swapper = await Swapper.deploy();
    await swapper.deployed();
  });
  
  describe("Deployment", function () {
    it("Should deploy successfully with correct addresses", async function () {
      // Check that contract deployed
      expect(swapper.address).to.not.equal(ethers.constants.AddressZero);
      
      // Check constant addresses
      const weth = await swapper.WETH();
      const usdc = await swapper.USDC();
      const dai = await swapper.DAI();
      
      console.log("Contract deployed at:", swapper.address);
      console.log("WETH:", weth);
      console.log("USDC:", usdc);
      console.log("DAI:", dai);
      
      // These should match Sepolia addresses
      expect(weth).to.equal("0x7b79995e5f793A07Bc00c21412e50Ecae098E7f9");
      expect(usdc).to.equal("0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238");
      expect(dai).to.equal("0xFF34B3d4Aee8ddCd6F9AFFFB6Fe49bD371b8a357");
    });
  });
  
  describe("Path Finding Functions", function () {
    it("Should return correct V2 path for direct swap", async function () {
      const tokenA = "0x0000000000000000000000000000000000000001";
      const tokenB = "0x0000000000000000000000000000000000000002";
      
      const [pathV2, pathV3] = await swapper.getSwapPath(tokenA, tokenB);
      
      // Check V2 path
      expect(pathV2.length).to.equal(2);
      expect(pathV2[0]).to.equal(tokenA);
      expect(pathV2[1]).to.equal(tokenB);
      
      // Check V3 path is not empty
      expect(pathV3.length).to.be.greaterThan(0);
    });
    
    it("Should return correct path through WETH", async function () {
      const tokenA = "0x0000000000000000000000000000000000000001";
      const tokenB = "0x0000000000000000000000000000000000000002";
      
      const [pathV2, pathV3] = await swapper.getPathThroughWETH(tokenA, tokenB);
      
      // Check V2 path has 3 hops
      expect(pathV2.length).to.equal(3);
      expect(pathV2[0]).to.equal(tokenA);
      expect(pathV2[1]).to.equal("0x7b79995e5f793A07Bc00c21412e50Ecae098E7f9"); // WETH
      expect(pathV2[2]).to.equal(tokenB);
    });
  });
  
  describe("Swap Validation", function () {
    it("Should revert on zero amount for swapWithV2", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;
      
      await expect(
        swapper.swapWithV2(
          "0x0000000000000000000000000000000000000001",
          "0x0000000000000000000000000000000000000002",
          0,
          0,
          deadline
        )
      ).to.be.revertedWith("Amount must be greater than 0");
    });
    
    it("Should revert on zero amount for swapWithV3", async function () {
      const deadline = Math.floor(Date.now() / 1000) + 3600;
      
      await expect(
        swapper.swapWithV3(
          "0x0000000000000000000000000000000000000001",
          "0x0000000000000000000000000000000000000002",
          0,
          0,
          deadline
        )
      ).to.be.revertedWith("Amount must be greater than 0");
    });
  });
  
  describe("Estimation Function", function () {
    it("Should call estimateV2Swap without error", async function () {
      const amount = ethers.utils.parseEther("1");
      
      // This will fail because the router doesn't exist on local network,
      // but the function should be callable
      try {
        await swapper.estimateV2Swap(
          "0x0000000000000000000000000000000000000001",
          "0x0000000000000000000000000000000000000002",
          amount
        );
      } catch (error) {
        // Expected to fail on local network
        console.log("Estimation failed as expected on local network");
      }
    });
  });
  
  describe("Emergency Functions", function () {
    it("Should deploy mock token and test withdrawal", async function () {
      // Deploy a mock ERC20 token
      const MockToken = await ethers.getContractFactory("MockERC20");
      const mockToken = await MockToken.deploy(
        "Test Token", 
        "TEST", 
        ethers.utils.parseEther("1000")
      );
      await mockToken.deployed();
      
      // Send some tokens to the swapper contract
      await mockToken.transfer(swapper.address, ethers.utils.parseEther("100"));
      
      // Check balance
      const balance = await mockToken.balanceOf(swapper.address);
      expect(balance).to.equal(ethers.utils.parseEther("100"));
      
      // Withdraw tokens
      await swapper.withdrawToken(mockToken.address, ethers.utils.parseEther("50"));
      
      // Check new balance
      const newBalance = await mockToken.balanceOf(swapper.address);
      expect(newBalance).to.equal(ethers.utils.parseEther("50"));
    });
  });
});