import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Public } from '@nestjs/authentication';

@ApiTags('Capabilities & Health')
@Controller()
export class CapabilitiesController {
  @Public()
  @Get('capabilities')
  @ApiOperation({
    summary: 'Capacidades del backend para interoperabilidad Front-Back',
    description:
      'Informa la versión de API y las variantes implementadas para que cualquier frontend oculte botones no soportados.',
  })
  @ApiResponse({
    status: 200,
    schema: {
      example: {
        apiVersion: '1',
        variants: ['lost-pet'],
      },
    },
  })
  getCapabilities() {
    return {
      apiVersion: '1',
      variants: ['lost-pet'],
    };
  }

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Estado del servicio' })
  getHealth() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}
