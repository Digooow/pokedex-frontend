import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type DevkitAgentCatalogResponse,
  type DevkitAgentThreadDetail,
  type DevkitAgentThreadListResponse,
  DevkitThreadIdParamSchema,
  type ListDevkitThreadsQuery,
  ListDevkitThreadsQuerySchema,
  type ResumeDevkitAgentApprovalInput,
  ResumeDevkitAgentApprovalSchema,
  type RunDevkitAgentInput,
  RunDevkitAgentInputSchema,
} from '@pokeverse/shared';
import {
  type AuthenticatedTrainer,
  CurrentTrainer,
} from '../../common/decorators/current-trainer.decorator';
import { Roles, Scopes } from '../../common/decorators/rbac.decorator';
import type { RequestWithTrace } from '../../common/middleware/correlation.middleware';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { DevkitAgentService } from './devkit-agent.service';

@Roles('TRAINER', 'MODERATOR', 'ADMIN')
@Scopes('devkit:run')
@Controller('devkit-agent')
export class DevkitAgentController {
  constructor(private readonly devkitAgentService: DevkitAgentService) {}

  @Get('catalog')
  getCatalog(
    @CurrentTrainer() trainer: AuthenticatedTrainer,
  ): Promise<DevkitAgentCatalogResponse> {
    return this.devkitAgentService.getCatalog(trainer.trainerId);
  }

  @Get('threads')
  listThreads(
    @CurrentTrainer() trainer: AuthenticatedTrainer,
    @Query(new ZodValidationPipe(ListDevkitThreadsQuerySchema))
    query: ListDevkitThreadsQuery,
  ): Promise<DevkitAgentThreadListResponse> {
    return this.devkitAgentService.listThreads(trainer.trainerId, query);
  }

  @Get('threads/:threadId')
  getThread(
    @CurrentTrainer() trainer: AuthenticatedTrainer,
    @Param('threadId', new ZodValidationPipe(DevkitThreadIdParamSchema))
    threadId: string,
  ): Promise<DevkitAgentThreadDetail> {
    return this.devkitAgentService.getThread(trainer.trainerId, threadId);
  }

  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @Post('runs')
  @HttpCode(HttpStatus.OK)
  runPrompt(
    @CurrentTrainer() trainer: AuthenticatedTrainer,
    @Req() req: RequestWithTrace,
    @Body(new ZodValidationPipe(RunDevkitAgentInputSchema))
    body: RunDevkitAgentInput,
  ): Promise<DevkitAgentThreadDetail> {
    return this.devkitAgentService.runPrompt({
      trainerId: trainer.trainerId,
      actorRole: trainer.role,
      input: body,
      traceId: req.traceId ?? null,
    });
  }

  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @Post('threads/:threadId/resume')
  @HttpCode(HttpStatus.OK)
  resumeApproval(
    @CurrentTrainer() trainer: AuthenticatedTrainer,
    @Req() req: RequestWithTrace,
    @Param('threadId', new ZodValidationPipe(DevkitThreadIdParamSchema))
    threadId: string,
    @Body(new ZodValidationPipe(ResumeDevkitAgentApprovalSchema))
    body: ResumeDevkitAgentApprovalInput,
  ): Promise<DevkitAgentThreadDetail> {
    return this.devkitAgentService.resumeApproval({
      trainerId: trainer.trainerId,
      actorRole: trainer.role,
      threadId,
      input: body,
      traceId: req.traceId ?? null,
    });
  }

  @Delete('threads/:threadId')
  @HttpCode(HttpStatus.OK)
  deleteThread(
    @CurrentTrainer() trainer: AuthenticatedTrainer,
    @Req() req: RequestWithTrace,
    @Param('threadId', new ZodValidationPipe(DevkitThreadIdParamSchema))
    threadId: string,
  ): Promise<{ readonly deleted: true; readonly threadId: string }> {
    return this.devkitAgentService.deleteThread({
      trainerId: trainer.trainerId,
      actorRole: trainer.role,
      threadId,
      traceId: req.traceId ?? null,
    });
  }
}
