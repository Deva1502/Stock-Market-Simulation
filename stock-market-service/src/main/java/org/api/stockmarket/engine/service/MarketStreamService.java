package org.api.stockmarket.engine.service;

import lombok.RequiredArgsConstructor;
import org.api.stockmarket.engine.dto.MarketStateDTO;
import org.api.stockmarket.modules.stocks.dto.StockBasicDTO;
import org.api.stockmarket.modules.stocks.dto.StockDTOMapper;
import org.api.stockmarket.modules.stocks.enums.StockViewType;
import org.api.stockmarket.modules.stocks.service.StockService;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class MarketStreamService {
    private final StockService stockService;
    private final MarketStateService marketStateService;
    private final Map<String, SseEmitter> emitters = new ConcurrentHashMap<>();

    public SseEmitter subscribe() {
        SseEmitter emitter = new SseEmitter(0L);
        String id = java.util.UUID.randomUUID().toString();
        emitters.put(id, emitter);
        emitter.onCompletion(() -> emitters.remove(id));
        emitter.onTimeout(() -> emitters.remove(id));
        emitter.onError(error -> emitters.remove(id));
        return emitter;
    }

    @Scheduled(fixedDelay = 1000)
    public void broadcastMarketUpdate() {
        if (emitters.isEmpty()) return;

        List<StockBasicDTO> stocks = StockDTOMapper.map(stockService.getAllStocks(), StockViewType.BASIC);
        MarketStreamPayload payload = new MarketStreamPayload(
                System.currentTimeMillis(),
                new MarketStateDTO(marketStateService.findMarketState()),
                stocks
        );

        emitters.forEach((id, emitter) -> {
            try {
                emitter.send(SseEmitter.event().name("market-update").data(payload));
            } catch (IOException | IllegalStateException exception) {
                emitters.remove(id);
                emitter.complete();
            }
        });
    }

    public record MarketStreamPayload(long timestamp, MarketStateDTO market, List<StockBasicDTO> stocks) {}
}
