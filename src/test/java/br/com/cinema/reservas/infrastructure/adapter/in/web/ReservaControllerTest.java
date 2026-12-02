package br.com.cinema.reservas.infrastructure.adapter.in.web;

import br.com.cinema.reservas.application.port.in.ReservarAssentoUseCase;
import br.com.cinema.reservas.domain.Reserva;
import br.com.cinema.reservas.domain.StatusReserva;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ReservaController.class)
@DisplayName("Testes do Driving Adapter Web - ReservaController")
class ReservaControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ReservarAssentoUseCase useCase;

    @Test
    @DisplayName("GET /api/v1/reservas/sessoes/{sessaoId}/assentos-ocupados retorna apenas assentoId e status")
    void deveRetornarAssentosOcupadosSemExporDadosSensiveis() throws Exception {
        UUID sessaoId = UUID.randomUUID();
        UUID assentoPendente = UUID.randomUUID();
        UUID assentoConfirmado = UUID.randomUUID();
        Instant agora = Instant.now();

        Reserva pendente = new Reserva(UUID.randomUUID(), sessaoId, assentoPendente, UUID.randomUUID(),
                new BigDecimal("35.00"), StatusReserva.PENDENTE, null, agora, agora.plusSeconds(600));
        Reserva confirmada = new Reserva(UUID.randomUUID(), sessaoId, assentoConfirmado, UUID.randomUUID(),
                new BigDecimal("35.00"), StatusReserva.CONFIRMADA, null, agora, agora.plusSeconds(600));

        when(useCase.listarAtivasPorSessao(sessaoId)).thenReturn(List.of(pendente, confirmada));

        mockMvc.perform(get("/api/v1/reservas/sessoes/{sessaoId}/assentos-ocupados", sessaoId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].assentoId").value(assentoPendente.toString()))
                .andExpect(jsonPath("$[0].status").value("PENDENTE"))
                .andExpect(jsonPath("$[0].clienteId").doesNotExist())
                .andExpect(jsonPath("$[0].id").doesNotExist())
                .andExpect(jsonPath("$[0].valor").doesNotExist())
                .andExpect(jsonPath("$[1].assentoId").value(assentoConfirmado.toString()))
                .andExpect(jsonPath("$[1].status").value("CONFIRMADA"));
    }

    @Test
    @DisplayName("GET /api/v1/reservas/sessoes/{sessaoId}/assentos-ocupados retorna lista vazia quando todos os assentos estao livres")
    void deveRetornarListaVaziaQuandoNaoHaAssentosOcupados() throws Exception {
        UUID sessaoId = UUID.randomUUID();
        when(useCase.listarAtivasPorSessao(sessaoId)).thenReturn(List.of());

        mockMvc.perform(get("/api/v1/reservas/sessoes/{sessaoId}/assentos-ocupados", sessaoId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }
}
