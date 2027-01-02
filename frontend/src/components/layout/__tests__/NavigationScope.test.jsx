import { describe, expect, it } from "vitest";
import { NAV_CATEGORIES } from "../TopNav";
import { riskChannels } from "../../../research/riskChannels";

describe("v1 active navigation", () => {
  it("archives Exposure without exposing it in the navigation or scenario shortcuts", () => {
    const paths = NAV_CATEGORIES.flatMap(category => category.tabs.map(tab => tab.path));
    expect(paths).toHaveLength(15);
    expect(paths).not.toContain("/exposure");
    expect(riskChannels.some(channel => channel.desk === "/exposure")).toBe(false);
    expect(paths).toContain("/transmission");
    expect(paths).toContain("/commodities");
  });
});
