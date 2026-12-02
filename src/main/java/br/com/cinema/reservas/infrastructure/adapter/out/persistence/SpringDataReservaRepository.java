package br.com.cinema.reservas.infrastructure.adapter.out.persistence;

import br.com.cinema.reservas.domain.StatusReserva;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

interface SpringDataReservaRepository extends JpaRepository<ReservaJpaEntity, UUID> {
    List<ReservaJpaEntity> findBySessaoIdAndStatusIn(UUID sessaoId, Collection<StatusReserva> statuses);
}
