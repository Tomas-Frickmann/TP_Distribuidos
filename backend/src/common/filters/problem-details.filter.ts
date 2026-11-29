import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

interface ProblemFieldError {
  field: string;
  message: string;
}

interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  code: string;
  errors?: ProblemFieldError[];
}

const STATUS_TITLES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
};

/**
 * Filtro global de excepciones que formatea todos los errores según RFC 9457 (application/problem+json).
 */
@Catch()
export class ProblemDetailsExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemDetailsExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const problem = this.toProblemDetails(exception);

    response
      .status(problem.status)
      .setHeader('Content-Type', 'application/problem+json')
      .json(problem);
  }

  private toProblemDetails(exception: unknown): ProblemDetails {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const raw = exception.getResponse();
      const title = STATUS_TITLES[status] ?? 'HTTP Error';

      if (typeof raw === 'string') {
        return {
          type: `https://httpstatuses.com/${status}`,
          title,
          status,
          detail: raw,
          code: this.defaultCode(status),
        };
      }

      const body = raw as Record<string, unknown>;
      const rawMessage = body.message;
      const code = typeof body.code === 'string' ? body.code : this.defaultCode(status);

      if (Array.isArray(rawMessage)) {
        const errors: ProblemFieldError[] = rawMessage.map((msg) => ({
          field: this.extractField(String(msg)),
          message: String(msg),
        }));
        return {
          type: `https://httpstatuses.com/${status}`,
          title,
          status,
          detail: 'Error de validación en los datos enviados',
          code: 'VALIDATION_ERROR',
          errors,
        };
      }

      return {
        type: `https://httpstatuses.com/${status}`,
        title,
        status,
        detail: typeof rawMessage === 'string' ? rawMessage : exception.message,
        code,
      };
    }

    this.logger.error('Error inesperado no controlado', exception instanceof Error ? exception.stack : String(exception));
    return {
      type: 'https://httpstatuses.com/500',
      title: STATUS_TITLES[HttpStatus.INTERNAL_SERVER_ERROR],
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail: 'Error interno del servidor',
      code: 'INTERNAL_SERVER_ERROR',
    };
  }

  private extractField(message: string): string {
    const firstWord = message.trim().split(/\s+/)[0];
    return firstWord || 'body';
  }

  private defaultCode(status: number): string {
    const map: Record<number, string> = {
      400: 'BAD_REQUEST',
      401: 'UNAUTHORIZED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      422: 'UNPROCESSABLE_ENTITY',
      429: 'RATE_LIMIT_EXCEEDED',
      501: 'NOT_IMPLEMENTED',
      502: 'BAD_GATEWAY',
      503: 'SERVICE_UNAVAILABLE',
    };
    return map[status] ?? 'INTERNAL_SERVER_ERROR';
  }
}
