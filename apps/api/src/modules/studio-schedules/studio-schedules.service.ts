import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { CreateStudioScheduleDto } from './dto/create-studio-schedule.dto';
import { UpdateStudioScheduleDto } from './dto/update-studio-schedule.dto';

@Injectable()
export class StudioSchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateStudioScheduleDto) {
    return this.prisma.studioSchedule.create({
      data: dto,
    });
  }

  async findAll(organizationId: string, branchId?: string, date?: string) {
    const classDate = date ? new Date(`${date}T00:00:00`) : undefined;
    const schedules = await this.prisma.studioSchedule.findMany({
      where: {
        organizationId,
        ...(branchId ? { branchId } : {}),
      },
      include: {
        instructor: true,
        classInstructors: {
          where: classDate ? { classDate } : { id: { in: [] } },
          include: { instructor: true },
        },
      },
      orderBy: [
        { dayOfWeek: 'asc' },
        { startTime: 'asc' },
      ],
    });

    const filtered = date
      ? schedules.filter((s) => {
          if (s.isActive === false) return false;
          if (s.specificDate && s.specificDate !== date) return false;
          if (s.validFrom && date < s.validFrom) return false;
          if (s.validUntil && date > s.validUntil) return false;
          if (s.pausedFrom && s.pausedUntil && date >= s.pausedFrom && date <= s.pausedUntil) {
            return false;
          }
          if (s.pausedFrom && !s.pausedUntil && date >= s.pausedFrom) {
            return false;
          }
          if (!s.pausedFrom && s.pausedUntil && date <= s.pausedUntil) {
            return false;
          }
          if (s.excludedDates) {
            const excluded = s.excludedDates
              .split(',')
              .map((d) => d.trim())
              .filter(Boolean);
            if (excluded.includes(date)) return false;
          }
          return true;
        })
      : schedules;

    return filtered.map(({ classInstructors, ...schedule }) => ({
      ...schedule,
      effectiveInstructor: classInstructors?.[0]?.instructor || schedule.instructor,
    }));
  }

  async findOne(id: string) {
    const schedule = await this.prisma.studioSchedule.findUnique({
      where: { id },
      include: {
        branch: {
          select: { id: true, name: true },
        },
        instructor: true,
      },
    });

    if (!schedule) {
      throw new NotFoundException(`Horario con ID ${id} no encontrado`);
    }

    return schedule;
  }

  async update(id: string, dto: UpdateStudioScheduleDto) {
    await this.findOne(id);
    return this.prisma.studioSchedule.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.studioSchedule.delete({
      where: { id },
    });
  }
}
