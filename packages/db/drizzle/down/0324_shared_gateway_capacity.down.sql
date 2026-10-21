-- DOWN migration for 0324_shared_gateway_capacity. Disable shared admission and drain first.
DROP FUNCTION aivo_capacity_enter(uuid,text,text,text,jsonb,double precision);
DROP TABLE "model_serving_capacity_requests";
DROP TABLE "model_serving_capacity_pools";
