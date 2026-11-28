.PHONY: all check clean
all: dist/server/index.js
dist/server/index.js: worker.mjs
	mkdir -p dist/server
	cp worker.mjs $@
check:
	node --check worker.mjs
clean:
	rm -rf dist
