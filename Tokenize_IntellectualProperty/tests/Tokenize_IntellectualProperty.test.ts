import { describe, expect, it } from "vitest";

const accounts = simnet.getAccounts();
const deployer = accounts.get("deployer")!;
const creator = accounts.get("wallet_1")!;
const investor1 = accounts.get("wallet_2")!;
const investor2 = accounts.get("wallet_3")!;

describe("IP Tokenization & Governance Contract", () => {
  
  it("creates an IP asset with tokens", () => {
    const { result } = simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Patent ABC-123"),
        Cl.stringAscii("Revolutionary blockchain patent"),
        Cl.uint(1000000)
      ],
      creator
    );
    expect(result).toBeOk(Cl.uint(1));
  });

  it("creator receives all initial tokens", () => {
    simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Copyright XYZ"),
        Cl.stringAscii("Music copyright"),
        Cl.uint(500000)
      ],
      creator
    );

    const balance = simnet.callReadOnlyFn(
      "ip-tokenization",
      "get-token-balance",
      [Cl.uint(1), Cl.principal(creator)],
      creator
    );
    expect(balance.result).toBeUint(500000);
  });

  it("transfers IP tokens between holders", () => {
    // Create IP
    simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Trademark"),
        Cl.stringAscii("Brand trademark"),
        Cl.uint(100000)
      ],
      creator
    );

    // Transfer tokens
    const { result } = simnet.callPublicFn(
      "ip-tokenization",
      "transfer-ip-tokens",
      [Cl.uint(1), Cl.uint(25000), Cl.principal(investor1)],
      creator
    );
    expect(result).toBeOk(Cl.bool(true));

    // Check balances
    const creatorBalance = simnet.callReadOnlyFn(
      "ip-tokenization",
      "get-token-balance",
      [Cl.uint(1), Cl.principal(creator)],
      creator
    );
    expect(creatorBalance.result).toBeUint(75000);

    const investor1Balance = simnet.callReadOnlyFn(
      "ip-tokenization",
      "get-token-balance",
      [Cl.uint(1), Cl.principal(investor1)],
      creator
    );
    expect(investor1Balance.result).toBeUint(25000);
  });

  it("calculates ownership percentage correctly", () => {
    // Create IP
    simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Software IP"),
        Cl.stringAscii("Software patent"),
        Cl.uint(100000)
      ],
      creator
    );

    // Transfer 30% to investor
    simnet.callPublicFn(
      "ip-tokenization",
      "transfer-ip-tokens",
      [Cl.uint(1), Cl.uint(30000), Cl.principal(investor1)],
      creator
    );

    // Check percentage (returns basis points: 3000 = 30%)
    const percentage = simnet.callReadOnlyFn(
      "ip-tokenization",
      "calculate-ownership-percentage",
      [Cl.uint(1), Cl.principal(investor1)],
      creator
    );
    expect(percentage.result).toBeUint(3000); // 30%
  });

  it("deposits revenue to IP asset", () => {
    // Create IP
    simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Design Patent"),
        Cl.stringAscii("Industrial design"),
        Cl.uint(100000)
      ],
      creator
    );

    // Deposit revenue
    const { result } = simnet.callPublicFn(
      "ip-tokenization",
      "deposit-revenue",
      [Cl.uint(1), Cl.uint(1000000)],
      deployer
    );
    expect(result).toBeOk(Cl.bool(true));

    // Check IP asset has revenue
    const ipAsset = simnet.callReadOnlyFn(
      "ip-tokenization",
      "get-ip-asset",
      [Cl.uint(1)],
      creator
    );
    expect(ipAsset.result).toBeSome(
      Cl.tuple({
        creator: Cl.principal(creator),
        name: Cl.stringAscii("Design Patent"),
        description: Cl.stringAscii("Industrial design"),
        "total-tokens": Cl.uint(100000),
        "circulating-tokens": Cl.uint(0),
        "revenue-pool": Cl.uint(1000000),
        "is-active": Cl.bool(true),
        "created-at": Cl.uint(0)
      })
    );
  });

  it("token holders claim proportional royalties", () => {
    // Create IP
    simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Tech Patent"),
        Cl.stringAscii("Technology patent"),
        Cl.uint(100000)
      ],
      creator
    );

    // Transfer 40% to investor
    simnet.callPublicFn(
      "ip-tokenization",
      "transfer-ip-tokens",
      [Cl.uint(1), Cl.uint(40000), Cl.principal(investor1)],
      creator
    );

    // Deposit revenue
    simnet.callPublicFn(
      "ip-tokenization",
      "deposit-revenue",
      [Cl.uint(1), Cl.uint(1000000)],
      deployer
    );

    // Investor claims (should get 40% = 400000)
    const { result } = simnet.callPublicFn(
      "ip-tokenization",
      "claim-royalties",
      [Cl.uint(1)],
      investor1
    );
    expect(result).toBeOk(Cl.uint(400000));
  });

  it("creates governance proposal", () => {
    // Create IP and distribute tokens
    simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Media IP"),
        Cl.stringAscii("Media content"),
        Cl.uint(100000)
      ],
      creator
    );

    simnet.callPublicFn(
      "ip-tokenization",
      "transfer-ip-tokens",
      [Cl.uint(1), Cl.uint(10000), Cl.principal(investor1)],
      creator
    );

    // Create proposal
    const { result } = simnet.callPublicFn(
      "ip-tokenization",
      "create-proposal",
      [
        Cl.uint(1),
        Cl.stringAscii("Licensing Agreement"),
        Cl.stringAscii("Approve new licensing deal"),
        Cl.stringAscii("licensing"),
        Cl.uint(100) // Duration in blocks
      ],
      investor1
    );
    expect(result).toBeOk(Cl.uint(1));
  });

  it("token holders vote on proposals", () => {
    // Setup
    simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Art IP"),
        Cl.stringAscii("Artwork copyright"),
        Cl.uint(100000)
      ],
      creator
    );

    simnet.callPublicFn(
      "ip-tokenization",
      "transfer-ip-tokens",
      [Cl.uint(1), Cl.uint(30000), Cl.principal(investor1)],
      creator
    );

    simnet.callPublicFn(
      "ip-tokenization",
      "transfer-ip-tokens",
      [Cl.uint(1), Cl.uint(20000), Cl.principal(investor2)],
      creator
    );

    // Create proposal
    simnet.callPublicFn(
      "ip-tokenization",
      "create-proposal",
      [
        Cl.uint(1),
        Cl.stringAscii("Revenue Distribution"),
        Cl.stringAscii("Change distribution model"),
        Cl.stringAscii("financial"),
        Cl.uint(100)
      ],
      creator
    );

    // Vote for
    const vote1 = simnet.callPublicFn(
      "ip-tokenization",
      "vote-on-proposal",
      [Cl.uint(1), Cl.bool(true)],
      investor1
    );
    expect(vote1.result).toBeOk(Cl.bool(true));

    // Vote against
    const vote2 = simnet.callPublicFn(
      "ip-tokenization",
      "vote-on-proposal",
      [Cl.uint(1), Cl.bool(false)],
      investor2
    );
    expect(vote2.result).toBeOk(Cl.bool(true));

    // Check proposal votes
    const proposal = simnet.callReadOnlyFn(
      "ip-tokenization",
      "get-proposal",
      [Cl.uint(1)],
      creator
    );
    expect(proposal.result).toBeSome(
      Cl.tuple({
        "ip-id": Cl.uint(1),
        proposer: Cl.principal(creator),
        title: Cl.stringAscii("Revenue Distribution"),
        description: Cl.stringAscii("Change distribution model"),
        "proposal-type": Cl.stringAscii("financial"),
        "votes-for": Cl.uint(30000),
        "votes-against": Cl.uint(20000),
        "is-active": Cl.bool(true),
        "is-executed": Cl.bool(false),
        "created-at": Cl.uint(0),
        "ends-at": Cl.uint(100)
      })
    );
  });

  it("prevents double voting", () => {
    // Setup
    simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Music IP"),
        Cl.stringAscii("Song copyright"),
        Cl.uint(100000)
      ],
      creator
    );

    simnet.callPublicFn(
      "ip-tokenization",
      "create-proposal",
      [
        Cl.uint(1),
        Cl.stringAscii("Test Proposal"),
        Cl.stringAscii("Test"),
        Cl.stringAscii("test"),
        Cl.uint(100)
      ],
      creator
    );

    // First vote
    simnet.callPublicFn(
      "ip-tokenization",
      "vote-on-proposal",
      [Cl.uint(1), Cl.bool(true)],
      creator
    );

    // Second vote should fail
    const { result } = simnet.callPublicFn(
      "ip-tokenization",
      "vote-on-proposal",
      [Cl.uint(1), Cl.bool(false)],
      creator
    );
    expect(result).toBeErr(Cl.uint(107)); // err-already-voted
  });

  it("closes and executes approved proposals", () => {
    // Setup
    simnet.callPublicFn(
      "ip-tokenization",
      "create-ip-asset",
      [
        Cl.stringAscii("Video IP"),
        Cl.stringAscii("Video content"),
        Cl.uint(100000)
      ],
      creator
    );

    simnet.callPublicFn(
      "ip-tokenization",
      "create-proposal",
      [
        Cl.uint(1),
        Cl.stringAscii("Execute Test"),
        Cl.stringAscii("Test execution"),
        Cl.stringAscii("test"),
        Cl.uint(100)
      ],
      creator
    );

    // Vote
    simnet.callPublicFn(
      "ip-tokenization",
      "vote-on-proposal",
      [Cl.uint(1), Cl.bool(true)],
      creator
    );

    // Close proposal
    const closeResult = simnet.callPublicFn(
      "ip-tokenization",
      "close-proposal",
      [Cl.uint(1)],
      creator
    );
    expect(closeResult.result).toBeOk(Cl.bool(true));

    // Execute proposal
    const executeResult = simnet.callPublicFn(
      "ip-tokenization",
      "execute-proposal",
      [Cl.uint(1)],
      creator
    );
    expect(executeResult.result).toBeOk(Cl.bool(true));
  });
});