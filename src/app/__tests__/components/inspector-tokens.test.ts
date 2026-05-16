import { describe, expect, test } from "bun:test";
import { tokenizeYamlLine, tokenizeDescribeLine } from "../../components/inspector-tokens";
import { YAML_COMMENT, YAML_KEY, TEXT_SUBTLE, YAML_VALUE } from "../../theme";

describe("tokenizeYamlLine", () => {
  test("empty line", () => {
    const tokens = tokenizeYamlLine("");
    expect(tokens[0]?.text).toBe(" ");
  });

  test("whitespace line", () => {
    const tokens = tokenizeYamlLine("   ");
    expect(tokens[0]?.text).toBe("   ");
  });

  test("comment line", () => {
    const tokens = tokenizeYamlLine("# this is a comment");
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.fg).toBe(YAML_COMMENT);
  });

  test("key: value line", () => {
    const tokens = tokenizeYamlLine("name: nginx");
    expect(tokens).toHaveLength(4);
    expect(tokens[0]?.text).toBe("");
    expect(tokens[1]?.text).toBe("name");
    expect(tokens[1]?.fg).toBe(YAML_KEY);
    expect(tokens[3]?.text).toBe("nginx");
    expect(tokens[3]?.fg).toBe(YAML_VALUE);
  });

  test("indented key: value", () => {
    const tokens = tokenizeYamlLine("  name: nginx");
    expect(tokens[0]?.text).toBe("  ");
    expect(tokens[1]?.text).toBe("name");
    expect(tokens[1]?.fg).toBe(YAML_KEY);
  });

  test("list item with value", () => {
    const tokens = tokenizeYamlLine("- name: nginx");
    expect(tokens[0]?.text).toBe("- ");
    expect(tokens[1]?.text).toBe("name");
    expect(tokens[1]?.fg).toBe(YAML_KEY);
  });

  test("bare list marker", () => {
    const tokens = tokenizeYamlLine("-");
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.fg).toBe(TEXT_SUBTLE);
  });

  test("key only (ends with colon)", () => {
    const tokens = tokenizeYamlLine("metadata:");
    expect(tokens).toHaveLength(3);
    expect(tokens[1]?.text).toBe("metadata");
    expect(tokens[1]?.fg).toBe(YAML_KEY);
    expect(tokens[2]?.text).toBe(":");
  });

  test("plain text fallthrough", () => {
    const tokens = tokenizeYamlLine("some random text");
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.fg).toBe(TEXT_SUBTLE);
  });
});

describe("tokenizeDescribeLine", () => {
  test("empty line", () => {
    const tokens = tokenizeDescribeLine("");
    expect(tokens[0]?.text).toBe(" ");
  });

  test("section header", () => {
    const tokens = tokenizeDescribeLine("Name: test-pod");
    expect(tokens).toHaveLength(3);
    expect(tokens[0]?.text).toBe("Name");
    expect(tokens[0]?.fg).toBe(YAML_KEY);
    expect(tokens[2]?.fg).toBe(YAML_VALUE);
  });

  test("indented key:  value (double space after colon)", () => {
    const tokens = tokenizeDescribeLine("  Namespace:  default");
    expect(tokens).toHaveLength(2);
    expect(tokens[0]?.fg).toBe(TEXT_SUBTLE);
    expect(tokens[1]?.fg).toBe(YAML_VALUE);
  });

  test("key: single value", () => {
    const tokens = tokenizeDescribeLine("key:value");
    expect(tokens).toHaveLength(3);
    expect(tokens[0]?.fg).toBe(TEXT_SUBTLE);
    expect(tokens[1]?.text).toBe(":");
    expect(tokens[2]?.text).toBe("value");
  });

  test("plain text", () => {
    const tokens = tokenizeDescribeLine("Some plain description text");
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.fg).toBe(TEXT_SUBTLE);
  });
});
