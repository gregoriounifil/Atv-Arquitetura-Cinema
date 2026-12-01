# Diagrama de Implantação — `cinema-api`

> **Escopo:** ambiente **local de desenvolvimento**. O projeto ainda não tem deploy em nenhum servidor ou nuvem — tudo roda na máquina do desenvolvedor.

## 1. Visão geral

A implantação local tem **um nó físico** (a máquina do desenvolvedor) com três ambientes de execução:

| Nó / Ambiente de execução | Artefato implantado | Porta(s) | Papel |
| :--- | :--- | :--- | :--- |
| **Navegador web** | Páginas estáticas (`index.html`, `filme.html`, `sessao.html`, `pedido.html`, `admin.html`) + JS/CSS | — | Interface do cliente e do admin |
| **JVM (Java 21)** | `cinema-0.0.1-SNAPSHOT.jar` (Spring Boot 4, Tomcat embarcado) | `8080` | Monólito modular: `catalogo`, `reservas`, `pagamentos`, `shared` |
| **Docker Engine → container `cinema-postgres`** | Imagem `postgres:16-alpine`, banco `cinema_db` | `5433 → 5432` | Persistência (JPA + Flyway) e outbox de eventos (`event_publication`) |
| **Docker Engine → container `cinema-rabbitmq`** | Imagem `rabbitmq:3.13-management-alpine` | `5672` (AMQP), `15672` (console) | Message broker (provisionado; ver observação abaixo) |

O gateway de pagamento **não é um nó externo**: é o `FakePaymentGatewayAdapter`, um componente dentro do próprio JAR que simula as respostas do cartão e do Pix.

## 2. Diagrama UML (PlantUML)

```plantuml
@startuml cinema-implantacao
title Diagrama de Implantação — cinema-api (ambiente local)
skinparam shadowing false
skinparam defaultFontName Arial
left to right direction

node "Máquina do Desenvolvedor" <<device>> {

  node "Navegador Web" <<executionEnvironment>> {
    artifact "index.html / filme.html /\nsessao.html / pedido.html /\nadmin.html + js/cine/*.js" as FRONT
    artifact "Thymeleaf renderizado\n(/pagamentos/checkout,\n/pagamentos/sandbox)" as VIEWS
  }

  node "JVM — Java 21\n(Virtual Threads)" <<executionEnvironment>> {
    node "Spring Boot 4 + Tomcat embarcado :8080" <<executionEnvironment>> {
      artifact "cinema-0.0.1-SNAPSHOT.jar" <<artifact>> as JAR {
        component "catalogo" as CAT
        component "reservas" as RES
        component "pagamentos" as PAG
        component "shared\n(eventos de domínio)" as SH
        component "FakePaymentGatewayAdapter\n(cartão + Pix simulados)" as GW
        component "Flyway\n(db/migration V1..V8)" as FLY
        component "Swagger UI\n/swagger-ui.html" as SWG
      }
    }
  }

  node "Docker Engine\n(docker compose — compose.yaml)" <<executionEnvironment>> {
    node "cinema-postgres\npostgres:16-alpine" <<container>> {
      database "cinema_db\n(tabelas de negócio +\nevent_publication)" as DB
    }
    node "cinema-rabbitmq\nrabbitmq:3.13-management" <<container>> {
      queue "Broker AMQP" as MQ
      artifact "Management UI" as MQUI
    }
  }
}

FRONT --> JAR : HTTP/JSON\nlocalhost:8080/api/v1/*
VIEWS --> JAR : HTTP (HTML)\nlocalhost:8080/pagamentos/*
PAG ..> GW : chamada em memória
JAR --> DB : JDBC\nlocalhost:5433
FLY ..> DB : migrações no startup
JAR ..> MQ : AMQP\nlocalhost:5672
MQUI ..> MQ
@enduml
```

## 3. Versão Mermaid (renderiza direto no GitHub)

O Mermaid não tem diagrama de implantação UML nativo; esta é uma aproximação com `flowchart`, usando os mesmos nós e conexões.

```mermaid
flowchart LR
    subgraph DEV["🖥️ «device» Máquina do Desenvolvedor"]
        direction LR

        subgraph BROWSER["«executionEnvironment» Navegador Web"]
            FRONT["«artifact»<br/>index / filme / sessao /<br/>pedido / admin .html<br/>+ js/cine/*.js"]
            VIEWS["«artifact»<br/>Views Thymeleaf<br/>/pagamentos/checkout<br/>/pagamentos/sandbox"]
        end

        subgraph JVM["«executionEnvironment» JVM Java 21 (Virtual Threads)"]
            subgraph BOOT["Spring Boot 4 · Tomcat :8080"]
                subgraph JAR["«artifact» cinema-0.0.1-SNAPSHOT.jar"]
                    CAT["catalogo"]
                    RES["reservas"]
                    PAG["pagamentos"]
                    SH["shared<br/>(eventos)"]
                    GW["FakePaymentGatewayAdapter"]
                    FLY["Flyway V1..V8"]
                end
            end
        end

        subgraph DOCKER["«executionEnvironment» Docker Engine (compose.yaml)"]
            subgraph PG["«container» cinema-postgres<br/>postgres:16-alpine"]
                DB[("cinema_db<br/>+ event_publication")]
            end
            subgraph RMQ["«container» cinema-rabbitmq<br/>rabbitmq:3.13-management"]
                MQ[["Broker AMQP :5672"]]
                MQUI["Management UI :15672"]
            end
        end
    end

    FRONT -- "HTTP/JSON<br/>localhost:8080/api/v1/*" --> JAR
    VIEWS -- "HTTP (HTML)<br/>localhost:8080/pagamentos/*" --> JAR
    PAG -. "em memória" .-> GW
    JAR -- "JDBC<br/>localhost:5433" --> DB
    FLY -. "migrações no startup" .-> DB
    JAR -. "AMQP<br/>localhost:5672" .-> MQ
```

## 4. Protocolos e portas

| Origem | Destino | Protocolo | Endereço |
| :--- | :--- | :--- | :--- |
| Navegador | Aplicação | HTTP | `http://localhost:8080` (páginas, `/api/v1/*`, `/swagger-ui.html`) |
| Aplicação | PostgreSQL | JDBC (TCP) | `localhost:5433` → porta `5432` do container |
| Aplicação | RabbitMQ | AMQP 0-9-1 (TCP) | `localhost:5672` |
| Navegador (dev) | RabbitMQ Management | HTTP | `http://localhost:15672` |

## 5. Como subir o ambiente

O projeto usa `spring-boot-docker-compose`: ao iniciar a aplicação, o Spring Boot lê o `compose.yaml` e sobe os containers do Postgres e do RabbitMQ sozinho (precisa do Docker Desktop aberto).

```powershell
.\mvnw.cmd spring-boot:run
```

Ordem de inicialização:

1. Spring Boot executa `docker compose up` → sobem `cinema-postgres` e `cinema-rabbitmq`.
2. Flyway aplica as migrações `V1..V8` no `cinema_db`.
3. Hibernate valida o schema (`ddl-auto: validate`).
4. Tomcat abre a porta `8080` e serve a API, as views Thymeleaf e os arquivos de `static/`.

## 6. Observações

- **Eventos entre módulos:** hoje os eventos (`AssentoReservadoEvent`, `PagamentoAprovadoEvent` etc.) trafegam **dentro da JVM**, via `@TransactionalEventListener`, com o registro de publicação persistido no Postgres (`event_publication`, Spring Modulith). O RabbitMQ está provisionado e a aplicação se conecta a ele, mas nenhum evento é externalizado para o broker ainda. Por isso a ligação com o RabbitMQ aparece **tracejada** no diagrama.
- **Gateway de pagamento:** simulado dentro do JAR (`FakePaymentGatewayAdapter`). Não há chamada de rede para um provedor externo.
- **Sem deploy remoto:** não há servidor, nuvem, proxy reverso nem HTTPS. Se um dia houver deploy, os nós "Docker Engine" e "JVM" viram nós de servidor e entram um proxy/load balancer na frente do Tomcat.
