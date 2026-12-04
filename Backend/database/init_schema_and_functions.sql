-- ==========================================
-- 1. CATÁLOGOS, MENÚ POR ROL Y SEGURIDAD
-- ==========================================
CREATE TABLE userstatus (
    statusid VARCHAR(3) PRIMARY KEY,
    description VARCHAR(50) NOT NULL,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE rol (
    rolid SERIAL PRIMARY KEY,
    rolname VARCHAR(50) NOT NULL UNIQUE,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE menu (
    menuid SERIAL PRIMARY KEY,
    title VARCHAR(80) NOT NULL,
    route VARCHAR(150) NOT NULL,
    icon VARCHAR(50),
    sortorder INT NOT NULL DEFAULT 1,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE rolemenu (
    rolid INT NOT NULL REFERENCES rol(rolid),
    menuid INT NOT NULL REFERENCES menu(menuid),
    PRIMARY KEY (rolid, menuid)
);

CREATE TABLE "user" (
    userid SERIAL PRIMARY KEY,
    username VARCHAR(20) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL,
    passwordhash TEXT NOT NULL,
    rol_rolid INT NOT NULL REFERENCES rol(rolid),
    userstatus_statusid VARCHAR(3) NOT NULL REFERENCES userstatus(statusid),
    isapproved BOOLEAN NOT NULL DEFAULT FALSE,
    islocked BOOLEAN NOT NULL DEFAULT FALSE,
    issessionactive BOOLEAN NOT NULL DEFAULT FALSE,
    failedattempts INT NOT NULL DEFAULT 0,
    lastlogin TIMESTAMP WITH TIME ZONE,
    resettoken VARCHAR(120),
    resettokenexpires TIMESTAMP WITH TIME ZONE,
    creationdate TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    usercreate INT,
    userapproval INT,
    dateapproval TIMESTAMP WITH TIME ZONE,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- ==========================================
-- 2. SERVICIOS, CAJAS, TURNOS Y CLIENTES
-- ==========================================
CREATE TABLE service (
    serviceid SERIAL PRIMARY KEY,
    servicename VARCHAR(100) NOT NULL,
    servicedescription VARCHAR(150) NOT NULL,
    speedmbps INT NOT NULL,
    price NUMERIC(12,2) NOT NULL,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE device (
    deviceid SERIAL PRIMARY KEY,
    devicename VARCHAR(50) NOT NULL,
    service_serviceid INT NOT NULL REFERENCES service(serviceid),
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE cash (
    cashid SERIAL PRIMARY KEY,
    cashdescription VARCHAR(50) NOT NULL,
    active CHAR(1) NOT NULL DEFAULT 'S',
    activeuserid INT REFERENCES "user"(userid),
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE usercash (
    user_userid INT NOT NULL REFERENCES "user"(userid),
    cash_cashid INT NOT NULL REFERENCES cash(cashid),
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (user_userid, cash_cashid)
);

CREATE TABLE attentiontype (
    attentiontypeid VARCHAR(3) PRIMARY KEY,
    prefix VARCHAR(2) NOT NULL,
    description VARCHAR(100) NOT NULL,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE attentionstatus (
    statusid SERIAL PRIMARY KEY,
    description VARCHAR(30) NOT NULL,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE turn (
    turnid SERIAL PRIMARY KEY,
    description VARCHAR(7) NOT NULL,
    date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    cash_cashid INT NOT NULL REFERENCES cash(cashid),
    usergestorid INT NOT NULL REFERENCES "user"(userid),
    usercajeroid INT REFERENCES "user"(userid),
    attentiontype_attentiontypeid VARCHAR(3) NOT NULL REFERENCES attentiontype(attentiontypeid),
    attentionstatus_statusid INT NOT NULL REFERENCES attentionstatus(statusid),
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE client (
    clientid SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    lastname VARCHAR(50) NOT NULL,
    identification VARCHAR(13) NOT NULL UNIQUE,
    email VARCHAR(120) NOT NULL,
    phonenumber VARCHAR(13) NOT NULL,
    address VARCHAR(100) NOT NULL,
    referenceaddress VARCHAR(100) NOT NULL,
    isactive BOOLEAN NOT NULL DEFAULT TRUE,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE attention (
    attentionid SERIAL PRIMARY KEY,
    turn_turnid INT NOT NULL REFERENCES turn(turnid),
    client_clientid INT NOT NULL REFERENCES client(clientid),
    attentiontype_attentiontypeid VARCHAR(3) NOT NULL REFERENCES attentiontype(attentiontypeid),
    attentionstatus_statusid INT NOT NULL REFERENCES attentionstatus(statusid),
    createdat TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- ==========================================
-- 3. CONTRATOS, MÉTODOS DE PAGO Y PAGOS
-- ==========================================
CREATE TABLE statuscontract (
    statusid VARCHAR(3) PRIMARY KEY,
    description VARCHAR(50) NOT NULL,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE methodpayment (
    methodpaymentid SERIAL PRIMARY KEY,
    description VARCHAR(50) NOT NULL,
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE contract (
    contractid SERIAL PRIMARY KEY,
    startdate TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    enddate TIMESTAMP WITH TIME ZONE NOT NULL,
    service_serviceid INT NOT NULL REFERENCES service(serviceid),
    statuscontract_statusid VARCHAR(3) NOT NULL REFERENCES statuscontract(statusid),
    client_clientid INT NOT NULL REFERENCES client(clientid),
    methodpayment_methodpaymentid INT NOT NULL REFERENCES methodpayment(methodpaymentid),
    parentcontractid INT REFERENCES contract(contractid),
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE payments (
    paymentid SERIAL PRIMARY KEY,
    paymentdate TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    amount NUMERIC(12,2) NOT NULL,
    client_clientid INT NOT NULL REFERENCES client(clientid),
    contract_contractid INT REFERENCES contract(contractid),
    isdeleted BOOLEAN NOT NULL DEFAULT FALSE
);

-- ==========================================
-- 4. FUNCIÓN: PRÓXIMO CÓDIGO DE TURNO (Ej: AC0001)
-- ==========================================
CREATE OR REPLACE FUNCTION fn_generate_next_turn_code(p_attentiontypeid VARCHAR(3))
RETURNS VARCHAR(7)
LANGUAGE plpgsql
AS $$
DECLARE
    v_prefix VARCHAR(2);
    v_last_num INT;
    v_next_code VARCHAR(7);
BEGIN
    SELECT prefix INTO v_prefix
    FROM attentiontype
    WHERE attentiontypeid = p_attentiontypeid AND isdeleted = FALSE;

    IF v_prefix IS NULL THEN
        RAISE EXCEPTION 'Tipo de atención inválido: %', p_attentiontypeid;
    END IF;

    SELECT COALESCE(MAX(CAST(SUBSTRING(description FROM 3 FOR 4) AS INT)), 0)
    INTO v_last_num
    FROM turn
    WHERE LEFT(description, 2) = v_prefix
      AND description ~ ('^' || v_prefix || '[0-9]{4}$');

    v_next_code := v_prefix || LPAD((v_last_num + 1)::TEXT, 4, '0');
    RETURN v_next_code;
END;
$$;

-- ==========================================
-- 5. DATOS SEMILLA INICIALES
-- ==========================================
INSERT INTO userstatus (statusid, description) VALUES
('ACT', 'Activo'),
('INA', 'Inactivo'),
('BLO', 'Bloqueado');

INSERT INTO rol (rolname) VALUES
('Administrador'),
('Gestor'),
('Cajero'),
('Cliente');

INSERT INTO statuscontract (statusid, description) VALUES
('VIG', 'Contrato vigente'),
('SUS', 'Contrato sustituido'),
('REN', 'Renovación de servicio'),
('CAN', 'Contrato cancelado');

INSERT INTO attentiontype (attentiontypeid, prefix, description) VALUES
('ATC', 'AC', 'Atención al cliente'),
('PGS', 'PS', 'Pago de servicio');

INSERT INTO attentionstatus (description) VALUES
('Pendiente'),
('En atención'),
('Atendido'),
('Cancelado');

INSERT INTO menu (title, route, icon, sortorder) VALUES
('Bienvenida', '/bienvenida', 'home', 1),
('Dashboard', '/dashboard', 'dashboard', 2),
('Usuarios', '/usuarios', 'users', 3),
('Asignación de Turnos', '/turnos', 'confirmation_number', 4),
('Procesos de Caja', '/caja', 'point_of_sale', 5),
('Clientes', '/clientes', 'person_search', 6);

INSERT INTO rolemenu (rolid, menuid)
SELECT r.rolid, m.menuid FROM rol r CROSS JOIN menu m
WHERE r.rolname = 'Administrador' AND m.route IN ('/bienvenida', '/dashboard', '/usuarios');

INSERT INTO rolemenu (rolid, menuid)
SELECT r.rolid, m.menuid FROM rol r CROSS JOIN menu m
WHERE r.rolname = 'Gestor' AND m.route IN ('/bienvenida', '/usuarios', '/turnos');

INSERT INTO rolemenu (rolid, menuid)
SELECT r.rolid, m.menuid FROM rol r CROSS JOIN menu m
WHERE r.rolname = 'Cajero' AND m.route IN ('/bienvenida', '/caja', '/clientes');

-- Usuarios iniciales (las contraseñas en texto plano se actualizan automáticamente a PBKDF2 en el primer login)
INSERT INTO "user" (username, email, passwordhash, rol_rolid, userstatus_statusid, isapproved)
SELECT 'admin1234', 'admin@viamatica.com', 'Admin1234', r.rolid, 'ACT', TRUE
FROM rol r WHERE r.rolname = 'Administrador';

INSERT INTO "user" (username, email, passwordhash, rol_rolid, userstatus_statusid, isapproved, usercreate, userapproval, dateapproval)
SELECT 'gestor123', 'gestor@viamatica.com', 'Gestor123', r.rolid, 'ACT', TRUE, 1, 1, NOW()
FROM rol r WHERE r.rolname = 'Gestor';

INSERT INTO "user" (username, email, passwordhash, rol_rolid, userstatus_statusid, isapproved, usercreate, userapproval, dateapproval)
SELECT 'cajero123', 'cajero1@viamatica.com', 'Cajero123', r.rolid, 'ACT', TRUE, 1, 1, NOW()
FROM rol r WHERE r.rolname = 'Cajero';

INSERT INTO "user" (username, email, passwordhash, rol_rolid, userstatus_statusid, isapproved, usercreate, userapproval, dateapproval)
SELECT 'cajero234', 'cajero2@viamatica.com', 'Cajero234', r.rolid, 'ACT', TRUE, 1, 1, NOW()
FROM rol r WHERE r.rolname = 'Cajero';

-- Cajas iniciales y asignación de cajeros
INSERT INTO cash (cashdescription, active) VALUES
('Caja 1 - Principal', 'S'),
('Caja 2 - Pagos Rápidos', 'S'),
('Caja 3 - Atención Especial', 'S');

INSERT INTO usercash (user_userid, cash_cashid)
SELECT u.userid, c.cashid FROM "user" u, cash c
WHERE u.username = 'cajero123' AND c.cashdescription = 'Caja 1 - Principal';

INSERT INTO usercash (user_userid, cash_cashid)
SELECT u.userid, c.cashid FROM "user" u, cash c
WHERE u.username = 'cajero234' AND c.cashdescription = 'Caja 2 - Pagos Rápidos';

-- Servicios y equipos iniciales
INSERT INTO service (servicename, servicedescription, speedmbps, price) VALUES
('Internet Hogar 100', 'Fibra óptica simétrica residencial 100 Mbps', 100, 25.00),
('Internet Plus 300', 'Fibra óptica alta velocidad 300 Mbps + WiFi 6', 300, 38.50),
('Internet Pro 600', 'Fibra óptica empresarial/hogar 600 Mbps + Mesh', 600, 55.00);

INSERT INTO device (devicename, service_serviceid)
SELECT 'Router Dual Band AC1200', serviceid FROM service WHERE servicename = 'Internet Hogar 100';

INSERT INTO device (devicename, service_serviceid)
SELECT 'Router WiFi 6 + ONT Fibra', serviceid FROM service WHERE servicename = 'Internet Plus 300';

INSERT INTO device (devicename, service_serviceid)
SELECT 'Kit Mesh WiFi 6 + ONT Gigabit', serviceid FROM service WHERE servicename = 'Internet Pro 600';

-- Formas de pago iniciales
INSERT INTO methodpayment (description) VALUES
('Efectivo'),
('Tarjeta de Crédito / Débito'),
('Transferencia Bancaria'),
('Débito Automático');