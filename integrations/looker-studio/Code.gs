// Community Connector do Looker Studio (Apps Script). Sem segredos no código:
// a chave de API é pedida ao usuário (authType KEY) e fica no Looker.
var cc = DataStudioApp.createCommunityConnector();

function getAuthType() {
  return cc.newAuthTypeResponse().setAuthType(cc.AuthType.KEY).setHelpUrl("https://example.invalid/README").build();
}
function isAuthValid() { return !!PropertiesService.getUserProperties().getProperty("dscc.key"); }
function setCredentials(request) {
  PropertiesService.getUserProperties().setProperty("dscc.key", request.key);
  return { errorCode: "NONE" };
}
function resetAuth() { PropertiesService.getUserProperties().deleteProperty("dscc.key"); }
function isAdminUser() { return false; }

function getConfig() {
  var c = cc.getConfig();
  c.newTextInput().setId("baseUrl").setName("URL base do OpenSEO");
  c.newTextInput().setId("projectId").setName("ID do projeto");
  c.setDateRangeRequired(true);
  return c.build();
}

function getFields() {
  var f = cc.getFields(), t = cc.FieldType, a = cc.AggregationType;
  f.newDimension().setId("date").setName("Data").setType(t.YEAR_MONTH_DAY);
  f.newDimension().setId("keyword").setName("Palavra-chave").setType(t.TEXT);
  f.newDimension().setId("device").setName("Dispositivo").setType(t.TEXT);
  f.newMetric().setId("position").setName("Posição").setType(t.NUMBER).setAggregation(a.AVG);
  f.newMetric().setId("clicks").setName("Cliques").setType(t.NUMBER).setAggregation(a.SUM);
  f.newMetric().setId("impressions").setName("Impressões").setType(t.NUMBER).setAggregation(a.SUM);
  return f;
}
function getSchema() { return { schema: getFields().build() }; }

function getData(request) {
  var cfg = request.configParams, range = request.dateRange;
  var url = cfg.baseUrl.replace(/\/$/, "") + "/export/rank-tracking?projectId=" +
    encodeURIComponent(cfg.projectId) + "&from=" + range.startDate + "&to=" + range.endDate;
  var res = UrlFetchApp.fetch(url, {
    headers: { Authorization: "Bearer " + PropertiesService.getUserProperties().getProperty("dscc.key") },
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() >= 400) {
    cc.newUserError().setText("Falha na leitura (HTTP " + res.getResponseCode() + "). Chave inválida ou revogada?").throwException();
  }
  var body = JSON.parse(res.getContentText());
  if (body.projectId !== cfg.projectId) {
    cc.newUserError().setText("Resposta de outro projeto rejeitada.").throwException();
  }
  var fields = getFields().forIds(request.fields.map(function (f) { return f.name; }));
  return {
    schema: fields.build(),
    rows: body.rows.map(function (r) {
      return { values: fields.asArray().map(function (f) {
        return f.getId() === "date" ? r.date.replace(/-/g, "") : r[f.getId()];
      }) };
    }),
  };
}
