import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  OvenbirdAuthError,
  OvenbirdError,
  OvenbirdNotFoundError,
  OvenbirdRateLimitError,
  OvenbirdValidationError,
} from '@ovenbird/node';

/**
 * Traduce errores del SDK de Ovenbird a excepciones HTTP estándar de NestJS
 * para que el filtro RFC 9457 responda con códigos adecuados sin filtrar credenciales.
 */
export function mapOvenbirdError(error: unknown): never {
  if (error instanceof OvenbirdNotFoundError) {
    throw new NotFoundException({
      message: error.message || 'Dispositivo o recurso no encontrado en Ovenbird',
      code: 'OVENBIRD_NOT_FOUND',
    });
  }

  if (error instanceof OvenbirdValidationError) {
    throw new UnprocessableEntityException({
      message: error.message || 'Parámetros inválidos para el dispositivo Ovenbird',
      code: 'OVENBIRD_VALIDATION_ERROR',
    });
  }

  if (error instanceof OvenbirdRateLimitError) {
    throw new HttpException(
      {
        message: 'Límite de peticiones alcanzado en Ovenbird Cloud. Reintentá en unos segundos.',
        code: 'OVENBIRD_RATE_LIMIT',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  if (error instanceof OvenbirdAuthError) {
    throw new BadGatewayException({
      message: 'Error de autenticación del servidor contra Ovenbird Cloud',
      code: 'OVENBIRD_AUTH_ERROR',
    });
  }

  if (error instanceof OvenbirdError) {
    throw new BadGatewayException({
      message: error.message || 'Error al comunicarse con Ovenbird Cloud',
      code: 'OVENBIRD_ERROR',
    });
  }

  throw new ServiceUnavailableException({
    message: 'No se pudo conectar con Ovenbird Cloud',
    code: 'OVENBIRD_UNAVAILABLE',
  });
}
