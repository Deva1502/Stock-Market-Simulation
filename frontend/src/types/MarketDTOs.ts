
export interface MarketStateDTO{
    date: string,
    running: boolean,
    currentIntervalMs: number,
    trajectory: string,
}

export interface MarketState{
    date: Date,
    running: boolean,
    currentIntervalMs: number,
    trajectory: string,
}

export function mapDTO(dto: MarketStateDTO): MarketState {
    // Strip Java ZonedDateTime zone suffix like "[Asia/Calcutta]" so JS Date parses it
    const normalizedDate = dto.date.replace(/\[.*\]$/, "");
    return {
        date: new Date(normalizedDate),
        running: dto.running,
        currentIntervalMs: dto.currentIntervalMs,
        trajectory: dto.trajectory,
    }
}