import * as fs from 'node:fs';
import * as path from 'node:path';
import { DynamicStructuredTool } from '@langchain/core/tools';
import type { StructuredToolInterface } from '@langchain/core/tools';
import { MCPAdapter } from '@langchain/mcp-adapters';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPokeverseMcpServer, findRepoRoot } from '@pokeverse/mcp/server';
import {
  DEVKIT_SENSITIVE_MCP_TOOLS,
  type DevkitMcpToolDescriptor,
  type DevkitMcpToolName,
} from '@pokeverse/shared';
import type { ApiEnvConfig } from '../../config/env.schema';

interface McpSessionHandle {
  readonly mode: 'in-memory' | 'stdio';
  readonly tools: StructuredToolInterface[];
  readonly descriptors: DevkitMcpToolDescriptor[];
  readonly resourceUris: string[];
  close(): Promise<void>;
}

function formatMcpContentResult(result: {
  readonly content?: ReadonlyArray<{
    readonly type: string;
    readonly text?: string;
  }>;
}): string {
  const parts = (result.content ?? [])
    .map((block) =>
      typeof block.text === 'string' ? block.text : JSON.stringify(block),
    )
    .filter(Boolean);
  return parts.join('\n') || '{}';
}

export function isSensitiveDevkitToolCall(
  toolName: string,
  args: Record<string, unknown>,
): boolean {
  if (toolName === 'run_workspace_check') {
    return true;
  }
  if (toolName === 'generate_procedural_texture') {
    const targetPath = args['outputRelativePath'];
    return typeof targetPath === 'string' && targetPath.trim().length > 0;
  }
  return false;
}

@Injectable()
export class McpDevkitBridgeService implements OnModuleDestroy {
  private readonly transportMode: 'in-memory' | 'stdio';
  private readonly repoRoot: string;
  private sessionPromise: Promise<McpSessionHandle> | null = null;

  constructor(config: ConfigService<ApiEnvConfig, true>) {
    this.transportMode = config.get('MCP_TRANSPORT_MODE', { infer: true });
    this.repoRoot = findRepoRoot(process.cwd());
  }

  getTransportMode(): 'in-memory' | 'stdio' {
    return this.transportMode;
  }

  async getLangChainTools(): Promise<StructuredToolInterface[]> {
    const session = await this.ensureSession();
    return session.tools;
  }

  async listToolDescriptors(): Promise<DevkitMcpToolDescriptor[]> {
    const session = await this.ensureSession();
    return session.descriptors;
  }

  async listResourceUris(): Promise<string[]> {
    const session = await this.ensureSession();
    return session.resourceUris;
  }

  async onModuleDestroy(): Promise<void> {
    if (!this.sessionPromise) {
      return;
    }
    const handle = await this.sessionPromise.catch(() => null);
    this.sessionPromise = null;
    if (handle) {
      await handle.close().catch(() => undefined);
    }
  }

  private ensureSession(): Promise<McpSessionHandle> {
    if (!this.sessionPromise) {
      this.sessionPromise = this.createSession().catch((err) => {
        this.sessionPromise = null;
        throw err;
      });
    }
    return this.sessionPromise;
  }

  private createSession(): Promise<McpSessionHandle> {
    if (this.transportMode === 'stdio') {
      const cliEntry = path.join(
        this.repoRoot,
        'apps',
        'mcp',
        'dist',
        'index.js',
      );
      if (fs.existsSync(cliEntry)) {
        return this.createStdioMcpSession(cliEntry);
      }
    }
    return this.createInMemoryMcpSession();
  }

  private async createInMemoryMcpSession(): Promise<McpSessionHandle> {
    const server: McpServer = createPokeverseMcpServer(this.repoRoot);
    const client = new Client({
      name: 'pokeverse-api-langgraph',
      version: '0.1.0',
    });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    const [toolList, resourceList] = await Promise.all([
      client.listTools(),
      client.listResources(),
    ]);

    const tools: StructuredToolInterface[] = toolList.tools.map(
      (mcpTool) =>
        new DynamicStructuredTool({
          name: mcpTool.name,
          description: mcpTool.description ?? mcpTool.name,
          schema: mcpTool.inputSchema,
          func: async (args: Record<string, unknown>) => {
            const response = await client.callTool({
              name: mcpTool.name,
              arguments: args,
            });
            const content = Array.isArray(response.content)
              ? (response.content as ReadonlyArray<{
                  readonly type: string;
                  readonly text?: string;
                }>)
              : undefined;
            const formatted = formatMcpContentResult({ content });
            if (response.isError) {
              throw new Error(formatted);
            }
            return formatted;
          },
        }),
    );

    const descriptors = toolList.tools.map((tool) => ({
      name: tool.name,
      title: tool.title ?? tool.name,
      description: tool.description ?? tool.name,
      requiresApproval: DEVKIT_SENSITIVE_MCP_TOOLS.includes(
        tool.name as DevkitMcpToolName,
      ),
    }));

    return {
      mode: 'in-memory',
      tools,
      descriptors,
      resourceUris: resourceList.resources.map((res) => res.uri),
      close: async () => {
        await Promise.all([client.close(), server.close()]);
      },
    };
  }

  private async createStdioMcpSession(
    cliEntry: string,
  ): Promise<McpSessionHandle> {
    const mcpClient = new MCPAdapter({
      throwOnLoadError: true,
      prefixToolNameWithServerName: false,
      servers: {
        'pokeverse-devkit': {
          transport: 'stdio',
          command: process.execPath,
          args: [cliEntry],
          env: {
            ...process.env,
            POKEVERSE_REPO_ROOT: this.repoRoot,
          },
        },
      },
    });

    const [tools, resourcesMap] = await Promise.all([
      mcpClient.listTools(),
      mcpClient.listResources('pokeverse-devkit'),
    ]);

    const descriptors: DevkitMcpToolDescriptor[] = tools.map((tool) => ({
      name: tool.name,
      title: tool.name,
      description: tool.description,
      requiresApproval: DEVKIT_SENSITIVE_MCP_TOOLS.includes(
        tool.name as DevkitMcpToolName,
      ),
    }));

    const resourceUris = Object.values(resourcesMap)
      .flat()
      .map((entry) => entry.uri);

    return {
      mode: 'stdio',
      tools,
      descriptors,
      resourceUris,
      close: async () => {
        await mcpClient.close();
      },
    };
  }
}
